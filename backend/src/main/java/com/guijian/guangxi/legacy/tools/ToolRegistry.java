package com.guijian.guangxi.legacy.tools;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.guijian.guangxi.adapter.LlmAdapter.ToolDef;
import com.guijian.guangxi.legacy.plan.TravelPlanAgent;
import com.guijian.guangxi.legacy.rag.RagService;
import jakarta.annotation.PostConstruct;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;

/**
 * 工具注册表——function calling 的白名单中枢。
 *
 * 白名单机制（任务硬性要求）：
 * 1. 模型侧：listDefs() 只输出注册过的工具，模型"看得见"的工具仅此 4 个；
 * 2. 执行侧：invoke() 逐 name 比对注册表，未注册工具直接拦截并回填错误，
 *    模型即使幻觉出其他工具名也无法触达任何业务逻辑。
 */
@Service
public class ToolRegistry {

    private static final Logger log = LoggerFactory.getLogger(ToolRegistry.class);

    private record ToolHandler(ToolDef def, ToolExecutor executor) {
    }

    /** 允许抛受检异常的工具执行器（invoke 统一兜底翻译为 JSON 错误） */
    @FunctionalInterface
    private interface ToolExecutor {
        String apply(JsonNode args) throws Exception;
    }

    private final Map<String, ToolHandler> handlers = new LinkedHashMap<>();
    private final RagService rag;
    private final TravelPlanAgent planAgent;
    private final ObjectMapper mapper = new ObjectMapper();

    @Value("${app.content.path:../content}")
    private String contentPath;

    /** foods.json 缓存（cityId → [{name,note}]） */
    private volatile JsonNode foodsIndex;

    public ToolRegistry(RagService rag, TravelPlanAgent planAgent) {
        this.rag = rag;
        this.planAgent = planAgent;
    }

    @PostConstruct
    void register() {
        register("getWeather", "查询广西城市某天的天气（模拟数据，含气温/天气/出游建议）",
                """
                {"type":"object","properties":{
                  "city":{"type":"string","description":"城市名，如：桂林/南宁/北海/百色"},
                  "date":{"type":"string","description":"日期，如：今天/明天/后天或 2026-11-11"}},
                "required":["city","date"]}""",
                this::weather);
        register("getAttractionDetail", "读取景点全量资料（概览/地理/传说/历史/风物四重叙事）",
                """
                {"type":"object","properties":{
                  "attractionId":{"type":"string","description":"景点 ID，如：guilin-lijiang"}},
                "required":["attractionId"]}""",
                this::attractionDetail);
        register("planRoute", "规划主题行程：按城市/天数/兴趣标签输出结构化行程",
                """
                {"type":"object","properties":{
                  "city":{"type":"string","description":"限定城市（可空）"},
                  "days":{"type":"integer","description":"天数，1~7"},
                  "tags":{"type":"array","items":{"type":"string"},"description":"兴趣标签：山水/红色/海滨/美食"}},
                "required":["days"]}""",
                this::route);
        register("getFoods", "查询城市特色美食推荐位",
                """
                {"type":"object","properties":{
                  "city":{"type":"string","description":"城市名，如：桂林/南宁/北海/百色"}},
                "required":["city"]}""",
                this::foods);
        log.info("工具注册完成：{} 个（白名单）", handlers.size());
    }

    private void register(String name, String description, String parametersJson,
                          ToolExecutor executor) {
        handlers.put(name, new ToolHandler(new ToolDef(name, description, parametersJson), executor));
    }

    /** 模型可见的工具清单（白名单） */
    public List<ToolDef> listDefs() {
        return handlers.values().stream().map(ToolHandler::def).toList();
    }

    /**
     * 白名单校验 + 执行。任何异常都翻译为 JSON 错误回填给模型（模型可据此向用户解释），绝不抛断对话。
     */
    public String invoke(String name, String argumentsJson) {
        ToolHandler h = handlers.get(name);
        if (h == null) {
            log.warn("拦截未注册工具调用：{}", name);
            return "{\"error\":\"工具未注册（白名单拦截）：只有 getWeather/getAttractionDetail/planRoute/getFoods 可用\"}";
        }
        try {
            JsonNode args = mapper.readTree(argumentsJson == null || argumentsJson.isBlank() ? "{}" : argumentsJson);
            return h.executor().apply(args);
        } catch (Exception e) {
            log.warn("工具 {} 执行失败", name, e);
            return "{\"error\":\"工具执行失败：" + e.getMessage() + "\"}";
        }
    }

    // ---------- 工具实现 ----------

    /** getWeather：确定性模拟天气（同城市同日期结果稳定，便于演示与录屏），后续可平替真实 API */
    private String weather(JsonNode args) {
        String city = args.path("city").asText("桂林");
        String date = args.path("date").asText("今天");
        // 城市基准温度 + 日期哈希偏移 → 确定性"伪随机"
        int base = switch (city.contains("北海") ? "beihai" : city) {
            case "beihai", "北海" -> 27;
            case "nanning", "南宁" -> 25;
            case "baise", "百色" -> 24;
            default -> 22; // 桂林
        };
        int seed = Math.abs((city + date).hashCode());
        int delta = seed % 5 - 2;
        int low = base + delta;
        int high = low + 6 + seed % 4;
        String[] skies = {"晴", "多云", "阴", "小雨"};
        String sky = skies[seed % skies.length];
        String suggestion = switch (sky) {
            case "小雨" -> "有小雨，游山水别有烟雨韵味，记得带伞、穿防滑鞋";
            case "晴" -> "天气晴好，适合户外游览，注意防晒补水";
            case "多云" -> "云量适中不晒，非常适合作业量较大的户外行程";
            default -> "天色偏阴，体感凉爽，适合徒步与拍照";
        };
        ObjectNode out = mapper.createObjectNode();
        out.put("city", city).put("date", date).put("weather", sky)
                .put("tempLow", low).put("tempHigh", high)
                .put("wind", "1-2 级").put("humidity", 55 + seed % 30)
                .put("suggestion", suggestion)
                .put("dataSource", "模拟数据（演示）");
        return out.toString();
    }

    /** getAttractionDetail：content/ 九景全量 JSON 原文 */
    private String attractionDetail(JsonNode args) {
        String id = args.path("attractionId").asText("");
        String raw = rag.attractionJson(id);
        if (raw == null) {
            return "{\"error\":\"景点不存在或未入库：" + id + "\"}";
        }
        return raw;
    }

    /** planRoute：复用 TravelPlanAgent（九景白名单 + stub 模板兜底），按城市过滤 */
    private String route(JsonNode args) {
        int days = Math.max(1, Math.min(7, args.path("days").asInt(2)));
        List<String> tags = new ArrayList<>();
        args.path("tags").forEach(t -> tags.add(t.asText()));
        String city = args.path("city").asText(null);
        TravelPlanAgent.PlanReq req = new TravelPlanAgent.PlanReq(city, days, null, tags);
        return mapper.valueToTree(planAgent.buildPlan(req)).toString();
    }

    /** getFoods：foods.json 按城市过滤 */
    private String foods(JsonNode args) throws Exception {
        String city = args.path("city").asText("桂林");
        JsonNode root = foodsIndex();
        String cityId = switch (city) {
            case "nanning", "南宁" -> "nanning";
            case "beihai", "北海" -> "beihai";
            case "baise", "百色" -> "baise";
            default -> "guilin";
        };
        List<Map<String, String>> list = new ArrayList<>();
        for (JsonNode f : root.path("foods")) {
            if (cityId.equals(f.path("cityId").asText())) {
                list.add(Map.of("name", f.path("name").asText(), "note", f.path("note").asText()));
            }
        }
        ObjectNode out = mapper.createObjectNode();
        out.put("city", city);
        com.fasterxml.jackson.databind.node.ArrayNode arr = out.putArray("foods");
        list.forEach(f -> {
            ObjectNode n = arr.addObject();
            n.put("name", f.get("name")).put("note", f.get("note"));
        });
        return out.toString();
    }

    private JsonNode foodsIndex() throws Exception {
        JsonNode local = foodsIndex;
        if (local != null) {
            return local;
        }
        synchronized (this) {
            if (foodsIndex == null) {
                Path p = Paths.get(contentPath).toAbsolutePath().normalize().resolve("foods.json");
                foodsIndex = mapper.readTree(Files.readString(p));
            }
            return foodsIndex;
        }
    }
}
