package com.guijian.guangxi.legacy.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.guijian.guangxi.adapter.ChatMessage;
import com.guijian.guangxi.adapter.LlmAdapter;
import com.guijian.guangxi.adapter.TtsAdapter;
import com.guijian.guangxi.legacy.plan.TravelPlanAgent;
import com.guijian.guangxi.rag.KnowledgeChunk;
import com.guijian.guangxi.legacy.rag.RagService;
import com.guijian.guangxi.legacy.session.ChatSessionService;
import com.guijian.guangxi.legacy.tools.ToolRegistry;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * AI 能力接口（SSE 流式）：
 * - POST /api/session  新建会话：返回 sessionId，后续 SSE 请求带上即续上下文
 * - POST /api/chat     RAG 知识问答（多轮）：检索知识块 → 依据资料流式回答（事件：sources/delta/done/error）
 * - POST /api/plan     路线规划 Agent：结构化行程（事件：plan/delta/done/error）
 * - POST /api/narrate  AI 讲解员：依据景点全量资料生成口播讲解词（事件：delta/done/error）
 * - POST /api/vision   多模态识景：照片描述（非流式，演示模式返回明确提示）
 * - POST /api/tts      语音合成：整段文本 → audio/wav（演示模式返回 503，前端回退本地语音）
 *
 * SSE 消息统一为 JSON：{type, text?/message?/items?/plan?}，前端按 type 分发。
 */
@RestController
@RequestMapping("/api")
public class AiController {

    private static final Logger log = LoggerFactory.getLogger(AiController.class);

    /** Java 21 虚拟线程：每个 SSE 连接独享，不阻塞 Servlet 线程池 */
    private static final java.util.concurrent.Executor SSE_EXECUTOR =
            java.util.concurrent.Executors.newVirtualThreadPerTaskExecutor();

    record ChatReq(String question, String attractionId, String sessionId) {
    }

    record NarrateReq(String attractionId) {
    }

    record VisionReq(String image, String hint) {
    }

    record TtsReq(String text) {
    }

    private final LlmAdapter llm;
    private final RagService rag;
    private final TtsAdapter tts;
    private final ChatSessionService sessions;
    private final TravelPlanAgent planAgent;
    private final ToolRegistry toolRegistry;
    private final ObjectMapper mapper;

    public AiController(LlmAdapter llm, RagService rag, TtsAdapter tts,
                        ChatSessionService sessions, TravelPlanAgent planAgent,
                        ToolRegistry toolRegistry, ObjectMapper mapper) {
        this.llm = llm;
        this.rag = rag;
        this.tts = tts;
        this.sessions = sessions;
        this.planAgent = planAgent;
        this.toolRegistry = toolRegistry;
        this.mapper = mapper;
    }

    /** 新建会话：前端拿到 sessionId 后，问答/规划请求都带上 */
    @PostMapping("/session")
    public Map<String, String> session() {
        return Map.of("sessionId", sessions.create());
    }

    @PostMapping(value = "/chat", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter chat(@RequestBody ChatReq req) {
        SseEmitter emitter = new SseEmitter(120_000L);
        String question = req.question() == null ? "" : req.question().trim();
        if (question.isEmpty()) {
            finishWithError(emitter, "问题不能为空");
            return emitter;
        }

        // 多轮：历史拼上下文做指代消解；检索 query 拼上一轮提问，缓解"它/这里"造成的召回偏差
        List<ChatMessage> history = sessions.history(req.sessionId());
        String prevQuestion = sessions.lastUserMessage(req.sessionId());
        String searchQuery = prevQuestion == null ? question : prevQuestion + " " + question;
        List<RagService.Retrieved> hits = rag.search(searchQuery, req.attractionId(), 4);
        StringBuilder ctx = new StringBuilder();
        List<Map<String, String>> sources = new ArrayList<>();
        int i = 1;
        for (RagService.Retrieved h : hits) {
            KnowledgeChunk c = h.chunk();
            ctx.append("[").append(i++).append("] ")
                    .append(c.attractionName()).append("·").append(c.section())
                    .append("：").append(c.text()).append("\n\n");
            sources.add(Map.of("name", c.attractionName(), "section", c.section()));
        }
        if (sources.isEmpty()) {
            finishWithError(emitter, "知识库为空，请检查 content/ 目录");
            return emitter;
        }

        String system = """
                你是文旅导览应用《桂见广西》的 AI 讲解员"桂桂"。回答规则：
                1. 只依据【参考资料】与工具查询结果回答；资料不足以回答时坦诚说明，可建议游客实地探访，严禁编造。
                2. 需要天气、美食、景点详情、行程规划等信息时，主动调用提供的工具查询，不要凭记忆编造数据。
                3. 结合【对话历史】理解指代——"它""这里""那个景点"指向上一轮谈到的景点，先在心里把指代还原成具体景点名再作答。
                4. 200 字以内，口语化、亲切，像导游面对游客。
                5. 涉及历史事件与人物保持严谨，不添加资料之外的"史实"。
                """;
        List<ChatMessage> messages = new ArrayList<>();
        messages.add(ChatMessage.system(system));
        messages.addAll(history);
        messages.add(ChatMessage.user("【参考资料】\n" + ctx + "【游客问题】" + question));

        StringBuilder collector = new StringBuilder();
        String sid = req.sessionId();
        // 工具调用循环：模型发起 → tool_call 事件推前端 → ToolRegistry 白名单执行 → 结果回填 → 继续生成
        SSE_EXECUTOR.execute(() -> {
            AtomicBoolean done = new AtomicBoolean(false);
            AtomicBoolean gotDelta = new AtomicBoolean(false);
            Runnable finish = () -> {
                if (done.compareAndSet(false, true)) {
                    send(emitter, Map.of("type", "done"));
                    emitter.complete();
                }
            };
            emitter.onTimeout(finish);
            emitter.onError(e -> done.set(true));
            try {
                send(emitter, Map.of("type", "sources", "items", sources));
                llm.chatWithTools(messages, toolRegistry.listDefs(), toolRegistry::invoke,
                        new LlmAdapter.ToolStreamHandler() {
                            @Override
                            public void onToolCall(String name, String argumentsJson) {
                                send(emitter, Map.of("type", "tool_call", "name", name, "args", argumentsJson));
                            }

                            @Override
                            public void onDelta(String delta) {
                                gotDelta.set(true);
                                collector.append(delta);
                                send(emitter, Map.of("type", "delta", "text", delta));
                            }

                            @Override
                            public void onComplete() {
                                if (!gotDelta.get()) {
                                    send(emitter, Map.of("type", "error", "message",
                                            "AI 返回了空回答：请检查 API Key 与模型配置"));
                                } else {
                                    try {
                                        sessions.append(sid, question, collector.toString());
                                    } catch (Exception ignored) {
                                        // 历史回写失败不影响本次回答
                                    }
                                }
                                finish.run();
                            }

                            @Override
                            public void onError(Throwable t) {
                                log.warn("LLM 流式失败", t);
                                send(emitter, Map.of("type", "error", "message", friendly(t)));
                                finish.run();
                            }
                        });
            } catch (Exception e) {
                log.warn("SSE 处理异常", e);
                finish.run();
            }
        });
        return emitter;
    }

    /**
     * 路线规划 Agent：先推 plan（结构化行程 JSON），再流式推口语化推荐语（delta），收尾 done。
     */
    @PostMapping(value = "/plan", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter plan(@RequestBody TravelPlanAgent.PlanReq req) {
        SseEmitter emitter = new SseEmitter(120_000L);
        int days = req.days() <= 0 ? 2 : Math.min(req.days(), 7);
        List<String> tags = req.tags() == null ? List.of() : req.tags();
        TravelPlanAgent.PlanReq normalized = new TravelPlanAgent.PlanReq(req.city(), days, req.budget(), tags);

        SSE_EXECUTOR.execute(() -> {
            try {
                Map<String, Object> plan = planAgent.buildPlan(normalized);
                send(emitter, Map.of("type", "plan", "plan", plan));
                if (planAgent.isStub()) {
                    // 演示模式：模板推荐语切块伪流式，无 Key 也完整可演示
                    String text = planAgent.stubNarration(plan);
                    for (int i = 0; i < text.length(); i += 6) {
                        send(emitter, Map.of("type", "delta", "text", text.substring(i, Math.min(text.length(), i + 6))));
                    }
                    send(emitter, Map.of("type", "done"));
                    emitter.complete();
                    return;
                }
                llm.chatStream(planAgent.narrationMessages(plan), new LlmAdapter.StreamHandler() {
                    @Override
                    public void onDelta(String delta) {
                        send(emitter, Map.of("type", "delta", "text", delta));
                    }

                    @Override
                    public void onComplete() {
                        send(emitter, Map.of("type", "done"));
                        emitter.complete();
                    }

                    @Override
                    public void onError(Throwable t) {
                        log.warn("行程推荐语生成失败", t);
                        send(emitter, Map.of("type", "error", "message", friendly(t)));
                        send(emitter, Map.of("type", "done"));
                        emitter.complete();
                    }
                });
            } catch (Exception e) {
                log.warn("行程规划失败", e);
                send(emitter, Map.of("type", "error", "message", friendly(e)));
                emitter.complete();
            }
        });
        return emitter;
    }

    @PostMapping(value = "/narrate", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter narrate(@RequestBody NarrateReq req) {
        SseEmitter emitter = new SseEmitter(120_000L);
        String raw = rag.attractionJson(req.attractionId());
        if (raw == null) {
            finishWithError(emitter, "景点不存在：" + req.attractionId());
            return emitter;
        }

        String system = """
                你是《桂见广西》的 AI 讲解员"桂桂"。请依据景点资料写一段 260~320 字的口播讲解词：
                - 第一句必须是 15 字以内的吸睛开场白，直接点出景点名，以句号结尾，让语音尽快开口；
                - 按"景—史—情"推进，有机融合地理、传说、历史、风物素材；
                - 多用句号断句，每句 20~40 字，便于逐句语音合成；
                - 口语化、短句，适合语音朗读；结尾一句引导游客身临其境。
                只使用资料中的信息，严禁编造。
                """;
        narrateStreamWithSentences(emitter, List.of(ChatMessage.system(system), ChatMessage.user("景点资料：\n" + raw)));
        return emitter;
    }

    /**
     * 讲解员专用流：delta 照常推送（字幕流式渲染），同时按句末标点切句推送 sentence 事件——
     * 前端每收到一句立即投喂 TTS，实现"边说边播"，首句不等全文生成。
     */
    private void narrateStreamWithSentences(SseEmitter emitter, List<ChatMessage> messages) {
        SSE_EXECUTOR.execute(() -> {
            AtomicBoolean done = new AtomicBoolean(false);
            AtomicBoolean gotDelta = new AtomicBoolean(false);
            Runnable finish = () -> {
                if (done.compareAndSet(false, true)) {
                    send(emitter, Map.of("type", "done"));
                    emitter.complete();
                }
            };
            emitter.onTimeout(finish);
            emitter.onError(e -> done.set(true));
            try {
                StringBuilder sentenceBuf = new StringBuilder();
                llm.chatStream(messages, new LlmAdapter.StreamHandler() {
                    @Override
                    public void onDelta(String delta) {
                        gotDelta.set(true);
                        send(emitter, Map.of("type", "delta", "text", delta));
                        // 句子缓冲：凑满一句（句末标点）即推送
                        sentenceBuf.append(delta);
                        String sentence;
                        while ((sentence = pollSentence(sentenceBuf)) != null) {
                            send(emitter, Map.of("type", "sentence", "text", sentence));
                        }
                    }

                    @Override
                    public void onComplete() {
                        // 收尾：缓冲里最后一句（无句末标点收尾）也要推送
                        if (sentenceBuf.length() > 0) {
                            send(emitter, Map.of("type", "sentence", "text", sentenceBuf.toString()));
                            sentenceBuf.setLength(0);
                        }
                        if (!gotDelta.get()) {
                            send(emitter, Map.of("type", "error", "message",
                                    "AI 返回了空回答：请检查 API Key 与模型配置"));
                        }
                        finish.run();
                    }

                    @Override
                    public void onError(Throwable t) {
                        log.warn("讲解词流式失败", t);
                        send(emitter, Map.of("type", "error", "message", friendly(t)));
                        finish.run();
                    }
                });
            } catch (Exception e) {
                log.warn("SSE 处理异常", e);
                finish.run();
            }
        });
    }

    /** 从缓冲切出一个完整句子（句末标点：。！？；换行，或连续省略号）；不足一句返回 null */
    private String pollSentence(StringBuilder buf) {
        for (int i = 0; i < buf.length(); i++) {
            char c = buf.charAt(i);
            if (c == '。' || c == '！' || c == '？' || c == '；' || c == '\n') {
                String s = buf.substring(0, i + 1);
                buf.delete(0, i + 1);
                return s;
            }
            if (c == '…' && i > 0 && buf.charAt(i - 1) == '…') {
                String s = buf.substring(0, i + 1);
                buf.delete(0, i + 1);
                return s;
            }
        }
        return null;
    }

    @PostMapping("/vision")
    public Map<String, Object> vision(@RequestBody VisionReq req) {
        String image = req.image();
        if (image == null || image.isBlank()) {
            return Map.of("error", "缺少图片");
        }
        if (!image.startsWith("data:")) {
            image = "data:image/jpeg;base64," + image;
        }
        String hint = req.hint() == null ? "" : req.hint().trim();
        String prompt = "这是游客上传的旅行照片"
                + (hint.isEmpty() ? "" : "，拍摄地可能与「" + hint + "」有关")
                + "。请用 80~150 字描述照片中的风景与氛围，再给一句简短旅行建议。地点不确定就明说，禁止编造。";
        try {
            return Map.of("text", llm.seeImage(prompt, image));
        } catch (UnsupportedOperationException e) {
            return Map.of("error", "识景功能需要配置真实大模型 Key 后可用（当前为演示模式）");
        } catch (Exception e) {
            log.warn("识景失败", e);
            return Map.of("error", friendly(e));
        }
    }

    /**
     * 语音合成：{text} → audio/wav 二进制（GLM-TTS 彤彤音色）。
     * 失败一律返回 JSON {error}，前端据此自动回退本地 speechSynthesis，讲解永不哑火。
     */
    @PostMapping("/tts")
    public ResponseEntity<byte[]> tts(@RequestBody TtsReq req) {
        String text = req.text() == null ? "" : req.text().trim();
        if (text.isEmpty()) {
            return jsonError(HttpStatus.BAD_REQUEST, "文本不能为空");
        }
        if (text.length() > 1000) {
            // 智谱 input 上限 1024，留余量；前端超长时走本地语音兜底
            return jsonError(HttpStatus.BAD_REQUEST, "文本过长，无法一次性合成语音");
        }
        try {
            byte[] audio = tts.synthesize(text);
            if (audio == null || audio.length == 0) {
                return jsonError(HttpStatus.SERVICE_UNAVAILABLE, "TTS 未配置（演示模式），请回退本地语音");
            }
            return ResponseEntity.ok()
                    .contentType(MediaType.parseMediaType("audio/wav"))
                    .cacheControl(CacheControl.noStore())
                    .body(audio);
        } catch (Exception e) {
            log.warn("TTS 合成失败", e);
            return jsonError(HttpStatus.BAD_GATEWAY, friendly(e));
        }
    }

    private ResponseEntity<byte[]> jsonError(HttpStatus status, String message) {
        try {
            return ResponseEntity.status(status)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(mapper.writeValueAsBytes(Map.of("error", message)));
        } catch (Exception ignored) {
            return ResponseEntity.status(status).build();
        }
    }

    // ---------- 流式公共骨架 ----------

    /**
     * 先推 sources（参考来源），再推 delta 增量，收尾 done（幂等，防 [DONE] 与兜底重复）。
     *
     * @param collector 非空时收集完整回答（多轮历史回写用）
     * @param afterSave 正常 onComplete 且 collector 有内容时回调（保存会话历史）；异常/超时不回调
     */
    private void stream(SseEmitter emitter, List<ChatMessage> messages, List<Map<String, String>> sources,
                        StringBuilder collector, Runnable afterSave) {
        SSE_EXECUTOR.execute(() -> {
            AtomicBoolean done = new AtomicBoolean(false);
            AtomicBoolean gotDelta = new AtomicBoolean(false);
            Runnable finish = () -> {
                if (done.compareAndSet(false, true)) {
                    send(emitter, Map.of("type", "done"));
                    emitter.complete();
                }
            };
            emitter.onTimeout(finish);
            emitter.onError(e -> done.set(true));
            try {
                if (sources != null) {
                    send(emitter, Map.of("type", "sources", "items", sources));
                }
                llm.chatStream(messages, new LlmAdapter.StreamHandler() {
                    @Override
                    public void onDelta(String delta) {
                        gotDelta.set(true);
                        if (collector != null) {
                            collector.append(delta);
                        }
                        send(emitter, Map.of("type", "delta", "text", delta));
                    }

                    @Override
                    public void onComplete() {
                        if (!gotDelta.get()) {
                            // 流"正常"结束却一个字没吐：多半是 Key/模型配置有误被静默吞掉
                            send(emitter, Map.of("type", "error", "message",
                                    "AI 返回了空回答：请检查 API Key 与模型配置"));
                        } else if (afterSave != null) {
                            try {
                                afterSave.run();
                            } catch (Exception ignored) {
                                // 历史回写失败不影响本次回答
                            }
                        }
                        finish.run();
                    }

                    @Override
                    public void onError(Throwable t) {
                        log.warn("LLM 流式失败", t);
                        send(emitter, Map.of("type", "error", "message", friendly(t)));
                        finish.run();
                    }
                });
            } catch (Exception e) {
                log.warn("SSE 处理异常", e);
                finish.run();
            }
        });
    }

    /**
     * 把底层异常翻译成用户能看懂、又能定位病因的中文提示。
     * 演示翻车保险：不暴露堆栈，但保留关键原因（401/429/未配置等）。
     */
    private String friendly(Throwable t) {
        String msg = t.getMessage() == null || t.getMessage().isBlank()
                ? t.getClass().getSimpleName() : t.getMessage();
        if (msg.contains("未配置 LLM_API_KEY")) {
            return "AI 服务未配置：请先设置 LLM_API_KEY 环境变量并重启后端";
        }
        if (msg.contains("未配置 TTS API Key")) {
            return "TTS 未配置：请设置 TTS_API_KEY 或 LLM_API_KEY 后重启后端";
        }
        if (msg.contains("401")) {
            return "智谱鉴权失败(401)：API Key 不正确，或账号未完成实名认证";
        }
        if (msg.contains("429")) {
            // 智谱 429 的原始 body 常含真实病因（并发超限/余额不足/模型未开通），必须透传才能定位
            int idx = msg.indexOf('：');
            String detail = idx >= 0 ? msg.substring(idx + 1) : "";
            return "请求过于频繁(429)：" + (detail.isBlank() ? "请稍等几秒再试" : detail);
        }
        if (msg.contains("timed out") || msg.contains("超时") || msg.contains("Connection") || msg.contains("连接")) {
            return "网络连接智谱失败：请检查网络后重试";
        }
        return "AI 服务异常：" + (msg.length() > 100 ? msg.substring(0, 100) + "…" : msg);
    }

    private void finishWithError(SseEmitter emitter, String message) {
        send(emitter, Map.of("type", "error", "message", message));
        emitter.complete();
    }

    private void send(SseEmitter emitter, Object payload) {
        try {
            emitter.send(SseEmitter.event().data(payload));
        } catch (IOException ignored) {
            // 客户端断开属正常现象
        }
    }
}
