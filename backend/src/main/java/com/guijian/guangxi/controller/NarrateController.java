package com.guijian.guangxi.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.guijian.guangxi.adapter.ChatMessage;
import com.guijian.guangxi.adapter.LlmAdapter;
import com.guijian.guangxi.adapter.LlmRouter;
import com.guijian.guangxi.common.SseHeartbeat;
import com.guijian.guangxi.service.ContentService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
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
 * 流式 AI 讲解（MUST-05 / CT-05）：事件子集 sentence、delta、degraded、done、error。
 *
 * <p>单次流至少 1 个 {@code sentence}（累积文本前 120 个码点，{@code index=0}）；
 * 上游失败按 SC-04 返回 200 + {@code degraded} + {@code done{degraded:true}}，不发 {@code error}。
 * 景点不存在时在流打开前返回 400 {@code UNKNOWN_ATTRACTION}（CT-04）。</p>
 */
@RestController
@RequestMapping("/api/narrate")
public class NarrateController {

    private static final Map<String, Object> DEGRADED_EVENT = Map.of(
            "type", "degraded",
            "code", "LLM_UNAVAILABLE",
            "message", "AI 服务暂时不可用，已切换至离线讲解模式。");

    private static final Map<String, Object> DONE_OK = Map.of("type", "done", "degraded", false);

    private static final Map<String, Object> DONE_DEGRADED = Map.of("type", "done", "degraded", true);

    private final LlmRouter llmRouter;
    private final String primaryModel;
    private final ContentService contentService;
    private final ObjectMapper objectMapper;

    public NarrateController(LlmRouter llmRouter, @Value("${app.llm.model}") String primaryModel,
                             ContentService contentService, ObjectMapper objectMapper) {
        this.llmRouter = llmRouter;
        this.primaryModel = primaryModel;
        this.contentService = contentService;
        this.objectMapper = objectMapper;
    }

    @PostMapping
    public SseEmitter narrate(@RequestBody NarrateRequest request, HttpServletRequest httpRequest,
                              HttpServletResponse httpResponse) throws IOException {
        if (contentService.getAttraction(request.attractionId()).isEmpty()) {
            httpRequest.setAttribute("audit.stage", "BUSINESS");
            httpRequest.setAttribute("audit.result", "FAILED");
            httpRequest.setAttribute("audit.status", 400);
            httpResponse.setStatus(400);
            httpResponse.setContentType("application/json;charset=UTF-8");
            httpResponse.getWriter().write(objectMapper.writeValueAsString(Map.of(
                    "code", "UNKNOWN_ATTRACTION",
                    "message", "景点不存在。",
                    "requestId", requestId(httpRequest))));
            return null;
        }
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
        StringBuilder buffer = new StringBuilder();
        llmRouter.chatStream(primaryModel, List.of(ChatMessage.user("请讲解景点 " + request.attractionId())),
                new LlmAdapter.StreamHandler() {

                    @Override
                    public void onDelta(String delta) {
                        buffer.append(delta);
                        send(emitter, "delta", Map.of("type", "delta", "text", delta));
                    }

                    @Override
                    public void onComplete() {
                        if (!terminal.compareAndSet(false, true)) {
                            return;
                        }
                        send(emitter, "sentence",
                                Map.of("type", "sentence", "text", sentenceText(buffer), "index", 0));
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

    private static String requestId(HttpServletRequest httpRequest) {
        Object value = httpRequest.getAttribute("requestId");
        return value instanceof String text && !text.isBlank() ? text : UUID.randomUUID().toString();
    }

    private static String sentenceText(StringBuilder buffer) {
        String text = buffer.toString().strip();
        if (text.isEmpty()) {
            return "暂无讲解内容。";
        }
        int codePoints = text.codePointCount(0, text.length());
        return codePoints <= 120 ? text : text.substring(0, text.offsetByCodePoints(0, 120));
    }

    private static void send(SseEmitter emitter, String event, Map<String, Object> data) {
        try {
            emitter.send(SseEmitter.event().name(event).data(data, MediaType.APPLICATION_JSON));
        } catch (IOException | IllegalStateException e) {
            emitter.complete();
        }
    }

    public record NarrateRequest(String attractionId) {
    }
}
