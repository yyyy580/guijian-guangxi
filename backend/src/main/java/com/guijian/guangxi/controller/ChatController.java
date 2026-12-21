package com.guijian.guangxi.controller;

import com.guijian.guangxi.adapter.ChatMessage;
import com.guijian.guangxi.adapter.LlmAdapter;
import com.guijian.guangxi.adapter.LlmRouter;
import com.guijian.guangxi.common.SseHeartbeat;
import com.guijian.guangxi.service.ContentService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * 流式问答（MUST-04 / CT-02）：SSE 转发 {@link LlmRouter} 的 T1→T2 流。
 *
 * <p>上游失败按 SC-04 处理：HTTP 200 + {@code degraded} 事件 + {@code done{degraded:true}}，
 * 不返回 5xx、不发 {@code error} 事件。请求体由 InputValidationFilter 的
 * {@code ReplayableRequestWrapper} 回放，{@code @RequestBody} 可正常读取。</p>
 *
 * <p>流首发送 1 个 {@code sources}（MUST-04）；非真实 RAG，全量景点摘要占位。</p>
 */
@RestController
@RequestMapping("/api/chat")
public class ChatController {

    private static final Map<String, Object> DEGRADED_EVENT = Map.of(
            "type", "degraded",
            "code", "LLM_UNAVAILABLE",
            "message", "AI 服务暂时不可用，已切换至离线讲解模式。");

    private static final Map<String, Object> DONE_OK = Map.of("type", "done", "degraded", false);

    private static final Map<String, Object> DONE_DEGRADED = Map.of("type", "done", "degraded", true);

    private final LlmRouter llmRouter;
    private final String primaryModel;
    private final ContentService contentService;

    public ChatController(LlmRouter llmRouter, @Value("${app.llm.model}") String primaryModel,
                          ContentService contentService) {
        this.llmRouter = llmRouter;
        this.primaryModel = primaryModel;
        this.contentService = contentService;
    }

    @PostMapping(produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter chat(@RequestBody ChatRequest request, HttpServletRequest httpRequest) {
        httpRequest.setAttribute("audit.model", primaryModel);
        SseEmitter emitter = new SseEmitter(60_000L);
        AtomicBoolean terminal = new AtomicBoolean(false);
        ScheduledFuture<?> heartbeat = SseHeartbeat.start(emitter);
        emitter.onTimeout(() -> {
            if (!terminal.compareAndSet(false, true)) {
                return;
            }
            heartbeat.cancel(false);
            send(emitter, "error", Map.of(
                    "code", "INTERNAL_ERROR",
                    "message", "服务内部错误，请稍后重试。",
                    "requestId", requestId(httpRequest),
                    "stage", "BUSINESS"));
            emitter.complete();
        });
        List<Map<String, String>> items = contentService.listAttractionSummaries();
        send(emitter, "sources", Map.of("type", "sources", "items", items));
        llmRouter.chatStream(primaryModel, List.of(ChatMessage.user(request.question())),
                new LlmAdapter.StreamHandler() {

                    @Override
                    public void onDelta(String delta) {
                        send(emitter, "delta", Map.of("type", "delta", "text", delta));
                    }

                    @Override
                    public void onComplete() {
                        if (!terminal.compareAndSet(false, true)) {
                            return;
                        }
                        send(emitter, "done", DONE_OK);
                        emitter.complete();
                    }

                    @Override
                    public void onError(Throwable error) {
                        if (!terminal.compareAndSet(false, true)) {
                            return;
                        }
                        httpRequest.setAttribute("audit.degraded", true);
                        send(emitter, "degraded", DEGRADED_EVENT);
                        send(emitter, "done", DONE_DEGRADED);
                        emitter.complete();
                    }
                });
        return emitter;
    }

    private static void send(SseEmitter emitter, String event, Map<String, Object> data) {
        try {
            emitter.send(SseEmitter.event().name(event).data(data, MediaType.APPLICATION_JSON));
        } catch (IOException | IllegalStateException e) {
            emitter.complete();
        }
    }

    private static String requestId(HttpServletRequest httpRequest) {
        Object value = httpRequest.getAttribute("requestId");
        return value instanceof String text && !text.isBlank() ? text : UUID.randomUUID().toString();
    }

    public record ChatRequest(String question, String attractionId) {
    }
}
