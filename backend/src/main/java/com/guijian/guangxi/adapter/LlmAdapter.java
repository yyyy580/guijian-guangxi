package com.guijian.guangxi.adapter;

import java.util.List;

/**
 * 大模型适配器——AI 深度能力的统一入口（对话 / 流式 / 向量 / 多模态）。
 * 供应商涨价/停服时仅需新增或切换实现类（application.yml: app.llm.provider），
 * 上层 RAG/问答/讲解代码零改动。
 */
public interface LlmAdapter {

    /** 多轮对话，返回完整回答 */
    String chat(List<ChatMessage> messages);

    /** 指定模型的多轮对话；默认实现忽略 model 并委托给 chat(messages)。 */
    default String chat(String model, List<ChatMessage> messages) {
        return chat(messages);
    }

    /** 单轮便捷入口 */
    default String chat(String prompt) {
        return chat(List.of(ChatMessage.user(prompt)));
    }

    /**
     * 流式对话：delta 增量回调（可能多线程单线程不定，Handler 实现需自行保序）。
     * 默认伪流式：一次性取回后切块推送，保证仅实现 chat() 的适配器也能流式联调。
     */
    default void chatStream(List<ChatMessage> messages, StreamHandler handler) {
        try {
            String full = chat(messages);
            for (int i = 0; i < full.length(); i += 6) {
                handler.onDelta(full.substring(i, Math.min(full.length(), i + 6)));
            }
            handler.onComplete();
        } catch (Exception e) {
            handler.onError(e);
        }
    }

    /** 指定模型的流式对话；默认实现忽略 model 并委托给 chatStream(messages, handler)。 */
    default void chatStream(String model, List<ChatMessage> messages, StreamHandler handler) {
        chatStream(messages, handler);
    }

    /** 文本批量向量化（RAG 检索用）；不支持的实现抛 UnsupportedOperationException */
    default List<float[]> embed(List<String> texts) {
        throw new UnsupportedOperationException("当前 LLM 适配器不支持向量嵌入");
    }

    /** 多模态识景：imageDataUrl 为 data:image/...;base64,xxx；不支持的实现抛异常 */
    default String seeImage(String prompt, String imageDataUrl) {
        throw new UnsupportedOperationException("当前 LLM 适配器不支持多模态识景");
    }

    /** 流式回调 */
    interface StreamHandler {
        void onDelta(String delta);

        void onComplete();

        default void onError(Throwable error) {
        }
    }

    // ---------- 工具调用（function calling） ----------

    /** 工具定义——name/description/JSON Schema 参数描述，白名单即注册表 */
    record ToolDef(String name, String description, String parametersJson) {
    }

    /** 工具执行器：由业务层（ToolRegistry）实现，返回结果字符串（JSON 文本） */
    interface ToolInvoker {
        String invoke(String name, String argumentsJson);
    }

    /** 工具调用流式回调：onToolCall 供 SSE 推送「正在查询…」状态 */
    interface ToolStreamHandler {
        void onToolCall(String name, String argumentsJson);

        void onDelta(String delta);

        void onComplete();

        default void onError(Throwable error) {
        }
    }

    /** 最多连续工具调用轮数（防模型循环调用打爆 API） */
    int MAX_TOOL_ROUNDS = 3;

    /**
     * 带工具调用的流式对话：
     * 模型可发起工具调用 → 调用方经 ToolInvoker（白名单内）执行 → 结果回填 → 模型继续生成。
     * 未覆写的适配器降级为普通流式（忽略工具），保证旧链路不破。
     */
    default void chatWithTools(List<ChatMessage> messages, List<ToolDef> tools,
                               ToolInvoker invoker, ToolStreamHandler handler) {
        chatStream(messages, new StreamHandler() {
            @Override
            public void onDelta(String delta) {
                handler.onDelta(delta);
            }

            @Override
            public void onComplete() {
                handler.onComplete();
            }

            @Override
            public void onError(Throwable error) {
                handler.onError(error);
            }
        });
    }
}
