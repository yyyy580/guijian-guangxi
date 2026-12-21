package com.guijian.guangxi.adapter;

import java.util.List;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/**
 * SC-11：stub 模式无网络、无 Key 条件下可用。
 *
 * <p>只返回硬编码文案，不读 Key、不联网、不读环境变量；
 * 流式、向量、多模态与工具调用均继承 {@link LlmAdapter} 的默认实现。</p>
 */
@Component
@ConditionalOnProperty(name = "app.llm.provider", havingValue = "stub", matchIfMissing = true)
public class StubLlmAdapter implements LlmAdapter {

    private static final String STUB_REPLY = "骨架就绪：这是 stub 模式下的占位回复。";

    /** 契约测试故障注入标记：仅当消息包含该标记且当前为 stub 适配器（provider=stub）时生效。 */
    static final String FAIL_AFTER_DELTA_MARKER = "__STUB_FAIL_AFTER_DELTA__";

    @Override
    public String chat(List<ChatMessage> messages) {
        return STUB_REPLY;
    }

    /**
     * 测试故障注入（仅 stub 模式）：类级 {@code @ConditionalOnProperty(app.llm.provider=stub)}
     * 保证本实现只在 stub 模式注册，不会影响 zhipu 真实 provider 链路。
     *
     * <p>当消息包含 {@link #FAIL_AFTER_DELTA_MARKER} 时，先发出一个 delta 再抛出异常，
     * 用于验证「SSE 流打开且已产生 delta 后上游异常」的降级终止链路（SC-04）。</p>
     */
    @Override
    public void chatStream(List<ChatMessage> messages, StreamHandler handler) {
        boolean injectFailure = messages.stream()
                .anyMatch(message -> message != null
                        && message.content() != null
                        && message.content().contains(FAIL_AFTER_DELTA_MARKER));
        if (!injectFailure) {
            LlmAdapter.super.chatStream(messages, handler);
            return;
        }
        handler.onDelta("（stub 故障注入）已产生首个 delta，随后模拟上游异常");
        handler.onError(new IllegalStateException("stub 故障注入：delta 后上游异常"));
    }
}
