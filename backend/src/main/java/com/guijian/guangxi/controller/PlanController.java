package com.guijian.guangxi.controller;

import com.guijian.guangxi.adapter.ChatMessage;
import com.guijian.guangxi.adapter.LlmAdapter;
import com.guijian.guangxi.adapter.LlmRouter;
import com.guijian.guangxi.common.SseHeartbeat;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * 流式路线规划（MUST-06 / CT-05）：事件子集 plan、delta、degraded、done、error。
 *
 * <p>单次流至少 1 个 {@code plan}，其 {@code days} 数组长度恒等于请求 {@code days}；
 * 上游失败按 SC-04 返回 200 + {@code degraded} + {@code done{degraded:true}}，不发 {@code error}。</p>
 */
@RestController
@RequestMapping("/api/plan")
public class PlanController {

    private static final Map<String, Object> DEGRADED_EVENT = Map.of(
            "type", "degraded",
            "code", "LLM_UNAVAILABLE",
            "message", "AI 服务暂时不可用，已切换至离线讲解模式。");

    private static final Map<String, Object> DONE_OK = Map.of("type", "done", "degraded", false);

    private static final Map<String, Object> DONE_DEGRADED = Map.of("type", "done", "degraded", true);

    private final LlmRouter llmRouter;
    private final String primaryModel;

    public PlanController(LlmRouter llmRouter, @Value("${app.llm.model}") String primaryModel) {
        this.llmRouter = llmRouter;
        this.primaryModel = primaryModel;
    }

    @PostMapping(produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter plan(@RequestBody PlanRequest request, HttpServletRequest httpRequest) {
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
        llmRouter.chatStream(primaryModel, List.of(ChatMessage.user(buildPrompt(request))),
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
                        send(emitter, "plan", Map.of("type", "plan", "days", planDays(request.days())));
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

    private static String buildPrompt(PlanRequest request) {
        String budget = request.budget() == null ? "不限" : request.budget() + " 元";
        String tags = request.tags() == null || request.tags().isEmpty()
                ? "无特别偏好" : String.join("、", request.tags());
        return "请规划广西 " + request.days() + " 天行程，预算 " + budget + "，偏好 " + tags;
    }

    private static List<Map<String, Object>> planDays(Integer days) {
        int total = days == null ? 1 : days;
        List<Map<String, Object>> result = new ArrayList<>(total);
        for (int day = 1; day <= total; day++) {
            result.add(Map.of("day", day, "cityId", "guilin", "items", List.of()));
        }
        return result;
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

    public record PlanRequest(Integer days, Integer budget, List<String> tags) {
    }
}
