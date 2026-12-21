package com.guijian.guangxi.adapter;

import java.util.List;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Primary;
import org.springframework.stereotype.Service;

import jakarta.annotation.PostConstruct;

/**
 * LLM 路由（5d-2b：T1→T2 + 每层重试 1 次）。
 *
 * <p>从容器中的 {@link LlmAdapter} 实现里选出唯一 delegate（Stub 或 Zhipu，由
 * {@code app.llm.provider} 互斥激活）。chat/chatStream 按 DA-08 走
 * T1 {@code app.llm.model} → T2 {@code app.llm.fallback-model}，每层可重试 1 次；
 * 流式一旦已发出 delta 则不再重试或降级，避免重复输出。T3 本地离线模板由 Service 层负责，
 * T1/T2 均失败时抛 {@code LlmException(retryable=false)}。T1 调用受 {@link CircuitBreaker}
 * 熔断保护（DA-08），T2 为最后兜底不参与熔断。</p>
 */
@Service
@Primary
public class LlmRouter implements LlmAdapter {

    private static final Logger log = LoggerFactory.getLogger(LlmRouter.class);

    @Autowired
    private List<LlmAdapter> adapters;

    @Value("${app.llm.model}")
    private String primaryModel;

    @Value("${app.llm.fallback-model}")
    private String fallbackModel;

    @Autowired
    private CircuitBreaker circuitBreaker;

    private LlmAdapter delegate;

    @PostConstruct
    void init() {
        List<LlmAdapter> candidates = adapters.stream()
                .filter(adapter -> !(adapter instanceof LlmRouter))
                .toList();
        if (candidates.size() != 1) {
            throw new IllegalStateException("LlmRouter 需要恰好 1 个 LlmAdapter 实现，实际 " + candidates.size());
        }
        this.delegate = candidates.get(0);
        log.info("LlmRouter 初始化：delegate={}, primaryModel={}, fallbackModel={}",
                delegate.getClass().getSimpleName(), primaryModel, fallbackModel);
    }

    @Override
    public String chat(List<ChatMessage> messages) {
        return chat(primaryModel, messages);
    }

    @Override
    public String chat(String model, List<ChatMessage> messages) {
        String primary = resolveModel(model);
        LlmException primaryFailure = null;
        if (!circuitBreaker.allowRequest(primary)) {
            log.warn("熔断跳过 T1：model={}", primary);
        } else {
            boolean recorded = false;
            try {
                String result = delegate.chat(primary, messages);
                circuitBreaker.recordSuccess(primary);
                recorded = true;
                return result;
            } catch (LlmException e) {
                primaryFailure = e;
                circuitBreaker.recordFailure(primary);
                recorded = true;
            } finally {
                if (!recorded) {
                    circuitBreaker.recordFailure(primary);
                }
            }
        }
        if (primaryFailure != null && primaryFailure.isRetryable()) {
            boolean retryRecorded = false;
            try {
                String result = delegate.chat(primary, messages);
                circuitBreaker.recordSuccess(primary);
                retryRecorded = true;
                return result;
            } catch (LlmException retryFailure) {
                circuitBreaker.recordFailure(primary);
                retryRecorded = true;
                primaryFailure = new LlmException(
                        primaryFailure.getMessage() + "；重试失败：" + retryFailure.getMessage(), false, retryFailure);
            } finally {
                if (!retryRecorded) {
                    circuitBreaker.recordFailure(primary);
                }
            }
        }
        try {
            return delegate.chat(fallbackModel, messages);
        } catch (LlmException fallbackFailure) {
            String primaryReason = primaryFailure == null
                    ? "T1 熔断跳过（" + primary + "）" : primaryFailure.getMessage();
            throw new LlmException("T1/T2 均失败：" + primaryReason
                    + "；" + fallbackFailure.getMessage(), false, fallbackFailure);
        }
    }

    @Override
    public void chatStream(List<ChatMessage> messages, StreamHandler handler) {
        chatStream(primaryModel, messages, handler);
    }

    @Override
    public void chatStream(String model, List<ChatMessage> messages, StreamHandler handler) {
        String primary = resolveModel(model);
        Throwable primaryFailure = null;
        if (!circuitBreaker.allowRequest(primary)) {
            log.warn("熔断跳过 T1 流式：model={}", primary);
        } else {
            boolean recorded = false;
            try {
                AtomicBoolean primaryDelta = new AtomicBoolean(false);
                Throwable failure = tryStream(primary, messages, handler, primaryDelta);
                if (failure == null) {
                    circuitBreaker.recordSuccess(primary);
                    recorded = true;
                    return;
                }
                primaryFailure = failure;
                circuitBreaker.recordFailure(primary);
                recorded = true;
                if (primaryDelta.get()) {
                    handler.onError(primaryFailure);
                    return;
                }
            } finally {
                if (!recorded) {
                    circuitBreaker.recordFailure(primary);
                }
            }
        }
        if (primaryFailure != null) {
            if (!(primaryFailure instanceof LlmException primaryException)) {
                handler.onError(primaryFailure);
                return;
            }
            if (primaryException.isRetryable()) {
                boolean retryRecorded = false;
                try {
                    AtomicBoolean retryDelta = new AtomicBoolean(false);
                    Throwable retryFailure = tryStream(primary, messages, handler, retryDelta);
                    if (retryFailure == null) {
                        circuitBreaker.recordSuccess(primary);
                        retryRecorded = true;
                        return;
                    }
                    circuitBreaker.recordFailure(primary);
                    retryRecorded = true;
                    if (retryDelta.get()) {
                        handler.onError(retryFailure);
                        return;
                    }
                } finally {
                    if (!retryRecorded) {
                        circuitBreaker.recordFailure(primary);
                    }
                }
            }
        }
        AtomicBoolean fallbackDelta = new AtomicBoolean(false);
        Throwable fallbackFailure = tryStream(fallbackModel, messages, handler, fallbackDelta);
        if (fallbackFailure == null) {
            return;
        }
        if (fallbackDelta.get()) {
            handler.onError(fallbackFailure);
            return;
        }
        handler.onError(new LlmException("T1/T2 流式均失败：" + fallbackFailure.getMessage(), false, fallbackFailure));
    }

    /**
     * 执行一次流式调用；返回 null 表示成功（onComplete 已转发），否则返回 onError 捕获的异常。
     * 依赖 delegate.chatStream 同步回调：方法返回时终态已确定（Stub/Zhipu 当前实现均满足）。
     */
    private Throwable tryStream(String model, List<ChatMessage> messages, StreamHandler handler,
                                AtomicBoolean deltaEmitted) {
        AtomicReference<Throwable> failure = new AtomicReference<>();
        delegate.chatStream(model, messages, new StreamHandler() {
            @Override
            public void onDelta(String delta) {
                deltaEmitted.set(true);
                handler.onDelta(delta);
            }

            @Override
            public void onComplete() {
                handler.onComplete();
            }

            @Override
            public void onError(Throwable error) {
                failure.set(error);
            }
        });
        return failure.get();
    }

    private String resolveModel(String model) {
        return model == null || model.isBlank() ? primaryModel : model;
    }

    @Override
    public String seeImage(String prompt, String imageDataUrl) {
        return delegate.seeImage(prompt, imageDataUrl);
    }

    @Override
    public List<float[]> embed(List<String> texts) {
        return delegate.embed(texts);
    }

    @Override
    public void chatWithTools(List<ChatMessage> messages, List<ToolDef> tools,
                              ToolInvoker invoker, ToolStreamHandler handler) {
        delegate.chatWithTools(messages, tools, invoker, handler);
    }
}
