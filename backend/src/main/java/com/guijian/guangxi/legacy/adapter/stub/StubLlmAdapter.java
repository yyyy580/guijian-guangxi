package com.guijian.guangxi.legacy.adapter.stub;

import com.guijian.guangxi.adapter.ChatMessage;
import com.guijian.guangxi.adapter.LlmAdapter;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.util.List;

/**
 * 占位实现：未配置真实 LLM 供应商时兜底，保证服务可启动、SSE 链路可联调。
 * 接入真实供应商：环境变量 LLM_PROVIDER=zhipu + LLM_API_KEY=xxx（application.yml: app.llm.provider）。
 *
 * 工具调用演示：按关键词规则"模拟模型决策"——命中即发起对应工具调用（白名单由 ToolRegistry 把关），
 * 执行结果回填后生成模板化回答，无 Key 也能完整演示 function calling 全链路。
 */
@Component
@ConditionalOnProperty(name = "app.llm.provider", havingValue = "stub", matchIfMissing = true)
public class StubLlmAdapter implements LlmAdapter {

    @Override
    public String chat(List<ChatMessage> messages) {
        String last = messages.get(messages.size() - 1).content();
        return "【演示模式】大模型 Key 尚未配置（app.llm.provider=stub）。"
                + "接入智谱后，这里将依据知识库资料流式回答。本次收到 " + last.length() + " 字输入。";
    }

    @Override
    public void chatWithTools(List<ChatMessage> messages, List<ToolDef> tools,
                              ToolInvoker invoker, ToolStreamHandler handler) {
        try {
            String question = lastUserQuestion(messages);
            String toolName = decideTool(question, tools);

            String toolResult = null;
            if (toolName != null) {
                String args = mockArguments(toolName, question);
                handler.onToolCall(toolName, args);
                toolResult = invoker.invoke(toolName, args); // 白名单校验与执行在 ToolRegistry
            }
            String answer = buildAnswer(question, toolName, toolResult);
            // 伪流式：6 字一块推送，与真实流式观感一致
            for (int i = 0; i < answer.length(); i += 6) {
                handler.onDelta(answer.substring(i, Math.min(answer.length(), i + 6)));
            }
            handler.onComplete();
        } catch (Exception e) {
            handler.onError(e);
        }
    }

    private String lastUserQuestion(List<ChatMessage> messages) {
        for (int i = messages.size() - 1; i >= 0; i--) {
            if ("user".equals(messages.get(i).role())) {
                return messages.get(i).content();
            }
        }
        return "";
    }

    /** 模拟模型决策：只允许调用已注册（白名单）工具，词表映射到演示工具集 */
    private String decideTool(String question, List<ToolDef> tools) {
        var names = tools.stream().map(ToolDef::name).toList();
        if (names.contains("getWeather") && question.contains("天气")) {
            return "getWeather";
        }
        if (names.contains("planRoute") && (question.contains("规划") || question.contains("行程"))) {
            return "planRoute";
        }
        if (names.contains("getFoods") && (question.contains("美食") || question.contains("小吃") || question.contains("特产"))) {
            return "getFoods";
        }
        return null; // 其余场景不调工具，走占位回答
    }

    /** 模拟参数抽取：城市/日期/天数/标签的词表匹配（演示级实现） */
    private String mockArguments(String tool, String question) {
        String city = matchCity(question);
        switch (tool) {
            case "getWeather" -> {
                String date = question.contains("后天") ? "后天" : question.contains("明天") ? "明天" : "今天";
                return "{\"city\":\"" + city + "\",\"date\":\"" + date + "\"}";
            }
            case "getFoods" -> {
                return "{\"city\":\"" + city + "\"}";
            }
            case "planRoute" -> {
                java.util.regex.Matcher m = java.util.regex.Pattern.compile("(\\d+)\\s*天").matcher(question);
                int days = m.find() ? Integer.parseInt(m.group(1)) : 2;
                StringBuilder tags = new StringBuilder();
                if (question.contains("红色")) tags.append("红色,");
                if (question.contains("山水")) tags.append("山水,");
                if (question.contains("海滨") || question.contains("海")) tags.append("海滨,");
                if (question.contains("美食")) tags.append("美食,");
                String tagArr = tags.length() == 0 ? "[]" : "[\"" + tags.substring(0, tags.length() - 1) + "\"]";
                return "{\"days\":" + days + ",\"tags\":" + tagArr + "}";
            }
            default -> {
                return "{}";
            }
        }
    }

    private String matchCity(String text) {
        if (text.contains("南宁")) return "南宁";
        if (text.contains("北海")) return "北海";
        if (text.contains("百色")) return "百色";
        if (text.contains("桂林")) return "桂林";
        return "桂林";
    }

    /** 模板回答：引用工具真实结果，演示模式语义清晰 */
    private String buildAnswer(String question, String toolName, String toolResult) {
        if (toolName == null || toolResult == null) {
            return chat(List.of(ChatMessage.user(question)));
        }
        String brief = toolResult.length() > 160 ? toolResult.substring(0, 160) + "…" : toolResult;
        return "【演示模式】我调用了 " + toolName + " 工具，查询结果：" + brief
                + "。接入智谱 Key 后，将基于工具结果生成更自然的口语化建议。";
    }

    /** 供日期类展示使用（预留） */
    @SuppressWarnings("unused")
    private String tomorrow() {
        return LocalDate.now().plusDays(1).toString();
    }
}
