package com.guijian.guangxi.legacy.plan;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.guijian.guangxi.adapter.ChatMessage;
import com.guijian.guangxi.adapter.LlmAdapter;
import com.guijian.guangxi.legacy.rag.RagService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 路线规划 Agent——从「问答」走向「代办」的第二类 AI 能力。
 *
 * 输入：天数 / 预算 / 兴趣标签（山水、红色、海滨、美食…）
 * 输出：结构化行程 JSON（day / city / attractions[] / food / reason）+ 流式口语化推荐语
 *
 * 防编造硬约束（双层）：
 * 1. 候选注入：prompt 只提供 content/ 已入库九景清单，要求 id 原样引用；
 * 2. 白名单校验：LLM 返回的景点 id 逐个比对 catalog，不在库内的整条剔除、名称以库内为准。
 *
 * 演示翻车保险：provider=stub 走内置模板；zhipu 调用失败同样回退模板，行程链路永不空手。
 */
@Service
public class TravelPlanAgent {

    private static final Logger log = LoggerFactory.getLogger(TravelPlanAgent.class);

    private final LlmAdapter llm;
    private final RagService rag;
    private final ObjectMapper mapper = new ObjectMapper();

    @Value("${app.llm.provider:stub}")
    private String provider;

    public TravelPlanAgent(LlmAdapter llm, RagService rag) {
        this.llm = llm;
        this.rag = rag;
    }

    /** 规划请求：限定城市（可空）、天数、预算（可空）、兴趣标签 */
    public record PlanReq(String city, int days, String budget, List<String> tags) {
    }

    /** 单日行程 */
    public record PlanDay(int day, String city, List<Map<String, String>> attractions,
                          String food, String reason) {
    }

    /**
     * 每城美食推荐位——取自团队内容基线（content 九景「风物延伸」篇），非 LLM 编造。
     */
    private static final Map<String, String> CITY_FOODS = Map.of(
            "baise", "芒果、凌云白毫茶",
            "nanning", "老友粉、酸嘢",
            "beihai", "海鲜、侨港糖水",
            "guilin", "桂林米粉、罗汉果");

    /**
     * 兴趣标签 → 候选景点池（stub 模板与 LLM 无关，id 全部来自 content/）。
     * 匹配规则：标签含关键字即入选，多标签合并；无命中走四城代表线。
     */
    private static final List<String> THEME_POOL_RED = List.of(
            "baise-qiyi-jinianguan", "tongling-daxiagu", "jingxi-equan");
    private static final List<String> THEME_POOL_SCENERY = List.of(
            "guilin-lijiang", "guilin-xiangbishan", "jingxi-equan", "tongling-daxiagu");
    private static final List<String> THEME_POOL_SEA = List.of(
            "beihai-yintan", "beihai-guantouling", "jingxi-equan");
    private static final List<String> THEME_POOL_FOOD = List.of(
            "nanning-qingxiushan", "nanning-yuanboyuan", "guilin-lijiang");
    private static final List<String> THEME_POOL_DEFAULT = List.of(
            "baise-qiyi-jinianguan", "guilin-lijiang", "beihai-yintan", "nanning-qingxiushan");

    /**
     * 生成结构化行程。stub 或 LLM 失败时走内置模板，返回统一结构：
     * {days, budget, tags, itinerary:[{day,city,attractions:[{id,name}],food,reason}]}
     */
    public Map<String, Object> buildPlan(PlanReq req) {
        int days = Math.max(1, Math.min(7, req.days()));
        List<RagService.AttractionBrief> catalog = rag.catalog();
        Map<String, RagService.AttractionBrief> byId = new LinkedHashMap<>();
        catalog.forEach(b -> byId.put(b.id(), b));

        List<PlanDay> itinerary;
        if (!"zhipu".equalsIgnoreCase(provider)) {
            itinerary = stubPlan(req, byId);
        } else {
            try {
                itinerary = llmPlan(req, byId);
            } catch (Exception e) {
                log.warn("LLM 行程规划失败，回退内置模板：{}", e.getMessage());
                itinerary = stubPlan(req, byId);
            }
        }
        if (itinerary.isEmpty()) {
            itinerary = stubPlan(req, byId); // LLM 输出景点全被白名单剔除时的最终兜底
        }
        // 结果侧硬校验：标题天数与 Day 区块数量必须一致，避免 LLM 少给/多给天数
        itinerary = normalizeItinerary(req, itinerary, byId, days);

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("days", days);
        out.put("city", req.city() == null ? "" : req.city());
        out.put("budget", req.budget() == null ? "" : req.budget());
        out.put("tags", req.tags() == null ? List.of() : req.tags());
        out.put("itinerary", itinerary);
        return out;
    }

    /**
     * 行程结果归一化：
     * 1) LLM/stub 输出天数与请求不一致时，回退到内容模板 stub，避免把不完整结构透传给前端；
     * 2) 逐日去重景点、重排 day 1..N；
     * 3) 候选景点不足时补“自由活动”日，保证 itinerary.size() 恒等于 days。
     */
    private List<PlanDay> normalizeItinerary(PlanReq req, List<PlanDay> plan,
                                             Map<String, RagService.AttractionBrief> byId, int days) {
        List<PlanDay> source = plan;
        if (source == null || source.size() != days || !cityPlanValid(source, req.city(), byId)) {
            source = stubPlan(req, byId);
        }
        List<PlanDay> out = new ArrayList<>(days);
        Set<String> used = new HashSet<>();
        String lastCity = req.city() == null || req.city().isBlank() ? "" : req.city();
        String lastFood = "当地特色美食";
        for (int i = 0; i < days; i++) {
            PlanDay day = i < source.size() ? source.get(i) : null;
            List<Map<String, String>> spots = new ArrayList<>();
            String city = lastCity;
            String food = lastFood;
            String reason = "建议自由活动，周边觅食与休整";
            if (day != null) {
                if (day.city() != null && !day.city().isBlank()) {
                    city = day.city();
                }
                if (day.food() != null && !day.food().isBlank()) {
                    food = day.food();
                }
                if (day.reason() != null && !day.reason().isBlank()) {
                    reason = day.reason();
                }
                for (Map<String, String> spot : day.attractions()) {
                    String id = spot.get("id");
                    if (id != null && used.add(id)) {
                        RagService.AttractionBrief b = byId.get(id);
                        if (b == null) {
                            continue;
                        }
                        // 限定城市时，跨城景点直接丢弃（LLM 偶尔会把邻近城市排进来）
                        if (req.city() != null && !req.city().isBlank() && !cityMatches(b, req.city())) {
                            continue;
                        }
                        spots.add(spot);
                        if (b.cityName() != null && !b.cityName().isBlank()) {
                            city = b.cityName();
                        }
                    }
                }
            }
            if (spots.isEmpty()) {
                reason = "建议自由活动，周边觅食与休整";
            }
            // 限定城市时，空白日/自由活动日也统一标注请求城市
            if (req.city() != null && !req.city().isBlank()) {
                city = req.city();
            }
            if (city == null || city.isBlank()) {
                city = "广西";
            }
            out.add(new PlanDay(i + 1, city, spots, food, reason));
            lastCity = city;
            lastFood = food;
        }
        return out;
    }

    /** 限定城市时校验 LLM 行程：任何跨城景点/跨城城市名都视为不合规，回退内容模板 */
    private boolean cityPlanValid(List<PlanDay> plan, String city,
                                  Map<String, RagService.AttractionBrief> byId) {
        if (city == null || city.isBlank()) {
            return true;
        }
        for (PlanDay day : plan) {
            if (day.city() != null && !day.city().isBlank() && !cityTextMatches(day.city(), city)) {
                return false;
            }
            for (Map<String, String> spot : day.attractions()) {
                RagService.AttractionBrief b = byId.get(spot.get("id"));
                if (b == null || !cityMatches(b, city)) {
                    return false;
                }
            }
        }
        return true;
    }

    private boolean cityMatches(RagService.AttractionBrief b, String city) {
        if (b == null || city == null) {
            return false;
        }
        String name = b.cityName();
        if (name != null && (name.contains(city) || city.contains(name))) {
            return true;
        }
        return b.cityId() != null && b.cityId().equalsIgnoreCase(city);
    }

    private boolean cityTextMatches(String a, String b) {
        return a != null && b != null && (a.contains(b) || b.contains(a));
    }

    /** 依据结构化行程生成口语化推荐语的 messages（流式输出用） */
    public List<ChatMessage> narrationMessages(Map<String, Object> plan) {
        String system = """
                你是《桂见广西》的旅行规划师"桂桂"。请根据给定的结构化行程，写一段 150~260 字的口语化行程推荐语：
                - 开头一句话点明主题与天数；
                - 按天推进，每天点出城市、景点与一句亮点（亮点只能来自行程里的 reason 与景点名，不要新增景点或史实）；
                - 提一句当地美食收尾；语气亲切，像导游朋友给建议。
                """;
        String user = "【行程 JSON】\n" + plan.get("itinerary");
        return List.of(ChatMessage.system(system), ChatMessage.user(user));
    }

    /** 是否演示模式（未接真实大模型） */
    public boolean isStub() {
        return !"zhipu".equalsIgnoreCase(provider);
    }

    /**
     * stub 模板的口语化推荐语——行程卡片 + 模板讲解，无 Key 也能完整演示规划链路。
     * 文案只引用行程内已有的城市/景点/美食/理由，不新增任何事实。
     */
    @SuppressWarnings("unchecked")
    public String stubNarration(Map<String, Object> plan) {
        StringBuilder sb = new StringBuilder();
        Object tags = plan.get("tags");
        String theme = (tags instanceof List<?> l && !l.isEmpty()) ? String.join("·", l.stream().map(String::valueOf).toList()) : "四城精华";
        sb.append("根据您 ").append(plan.get("days")).append(" 天「").append(theme)
                .append("」主题的需求，行程已经排好啦：");
        List<String> foods = new ArrayList<>();
        Object itObj = plan.get("itinerary");
        if (itObj instanceof List<?> itinerary) {
            for (Object d : itinerary) {
                if (!(d instanceof PlanDay day)) {
                    continue;
                }
                sb.append("第").append(day.day()).append("天在").append(day.city()).append("，");
                sb.append(day.attractions().stream().map(a -> a.get("name")).collect(java.util.stream.Collectors.joining("、")));
                sb.append("（").append(day.reason()).append("）；");
                if (!foods.contains(day.food())) {
                    foods.add(day.food());
                }
            }
        }
        sb.append("沿途别错过当地美味：").append(String.join("、", foods)).append("。");
        sb.append("行程卡片已生成，点击景点即可看详情，祝你玩得尽兴！");
        return sb.toString();
    }

    // ---------- LLM 规划（zhipu） ----------

    private List<PlanDay> llmPlan(PlanReq req, Map<String, RagService.AttractionBrief> byId) {
        StringBuilder candidate = new StringBuilder();
        for (RagService.AttractionBrief b : rag.catalog()) {
            candidate.append("- ").append(b.id())
                    .append("｜").append(b.name())
                    .append("｜").append(b.cityName())
                    .append("｜标签：").append(String.join("/", b.tags()))
                    .append("｜").append(b.summary()).append("\n");
        }
        String system = """
                你是《桂见广西》的行程规划师。硬性规则：
                1. 只能从【候选景点】中选点，输出里每个景点的 id 与 name 必须原样照抄候选清单，禁止编造任何景点；
                2. 行程必须正好安排满【天数】天：day 字段从 1 连续编号到天数，每天 1~2 个景点；候选景点不足以填满天数时，剩余天写空景点数组并在 reason 说明"建议自由活动/周边觅食"；
                3. 同一天的景点尽量同城市，顺路优先；
                4. food 只能写该城市的特色美食——百色：芒果、凌云白毫茶；南宁：老友粉、酸嘢；北海：海鲜、侨港糖水；桂林：桂林米粉、罗汉果。禁止写其他城市的食物；
                5. 严格输出 JSON，不要 markdown 代码块、不要解释文字，格式：
                {"itinerary":[{"day":1,"city":"城市名","attractions":[{"id":"候选中的id","name":"候选中的name"}],"food":"该城市美食","reason":"30字内选择理由"}]}
                """;
        String user = "【候选景点】\n" + candidate
                + "\n【需求】天数：" + req.days() + " 天（必须安排满 " + req.days() + " 天）"
                + (req.city() == null || req.city().isBlank() ? "" : "；限定城市：" + req.city() + "（只安排该城市及顺路景点）")
                + "；预算：" + (req.budget() == null || req.budget().isBlank() ? "不限" : req.budget())
                + "；兴趣标签：" + (req.tags() == null || req.tags().isEmpty() ? "不限" : String.join("、", req.tags()));

        String raw = llm.chat(List.of(ChatMessage.system(system), ChatMessage.user(user)));
        JsonNode node = extractJson(raw);
        if (node == null || !node.has("itinerary")) {
            throw new IllegalStateException("LLM 行程输出缺少 itinerary 字段");
        }

        List<PlanDay> days = new ArrayList<>();
        for (JsonNode d : node.path("itinerary")) {
            int dayNo = d.path("day").asInt(days.size() + 1);
            String city = d.path("city").asText("");
            List<Map<String, String>> spots = new ArrayList<>();
            Set<String> seen = new HashSet<>();
            for (JsonNode a : d.path("attractions")) {
                String id = a.path("id").asText("");
                RagService.AttractionBrief b = byId.get(id); // 白名单校验：不在库内的直接丢弃
                if (b == null || !seen.add(id)) {
                    continue;
                }
                spots.add(Map.of("id", b.id(), "name", b.name()));
            }
            if (spots.isEmpty()) {
                continue;
            }
            if (city.isBlank()) {
                city = byId.get(spots.get(0).get("id")).cityName();
            }
            String food = d.path("food").asText("");
            if (food.isBlank()) {
                food = CITY_FOODS.getOrDefault(byId.get(spots.get(0).get("id")).cityId(), "当地特色美食");
            }
            days.add(new PlanDay(dayNo, city, spots, food, d.path("reason").asText("贴合你的兴趣安排")));
        }
        return days;
    }

    /** 从 LLM 回复中提取 JSON（容忍 ```json 包裹与前后闲话）；失败返回 null */
    private JsonNode extractJson(String raw) {
        if (raw == null) {
            return null;
        }
        int start = raw.indexOf('{');
        int end = raw.lastIndexOf('}');
        if (start < 0 || end <= start) {
            return null;
        }
        try {
            return mapper.readTree(raw.substring(start, end + 1));
        } catch (Exception e) {
            return null;
        }
    }

    // ---------- 内置模板（stub / 兜底） ----------

    private List<PlanDay> stubPlan(PlanReq req, Map<String, RagService.AttractionBrief> byId) {
        List<String> pool = pickPool(req.tags());
        List<String> ids = new ArrayList<>(pool);
        ids.removeIf(id -> !byId.containsKey(id)); // 池子本身也过一遍白名单，防内容层后续改名
        if (req.city() != null && !req.city().isBlank()) {
            // 限定城市：优先保留该城景点，不足时保持原序（避免空行程）
            String c = req.city();
            List<String> filtered = new ArrayList<>();
            for (String id : ids) {
                RagService.AttractionBrief b = byId.get(id);
                if (b.cityName().contains(c) || c.contains(b.cityName()) || b.cityId().equalsIgnoreCase(c)) {
                    filtered.add(id);
                }
            }
            if (!filtered.isEmpty()) {
                ids = filtered;
            }
        }

        int days = Math.max(1, Math.min(7, req.days()));
        List<PlanDay> out = new ArrayList<>();
        if (ids.isEmpty()) {
            return out;
        }
        // 均匀切天：每天 1~2 景，多出的景点摊到前几天
        int base = ids.size() / days;
        int extra = ids.size() % days;
        int cursor = 0;
        String theme = themeLabel(req.tags());
        for (int day = 1; day <= days && cursor < ids.size(); day++) {
            int count = base + (day <= extra ? 1 : 0);
            if (count == 0) {
                count = 1; // 景点数少于天数：保证每天都有内容（末天会重复到前一天截断）
            }
            List<Map<String, String>> spots = new ArrayList<>();
            String cityId = null;
            for (int i = 0; i < count && cursor < ids.size(); i++, cursor++) {
                RagService.AttractionBrief b = byId.get(ids.get(cursor));
                spots.add(Map.of("id", b.id(), "name", b.name()));
                cityId = b.cityId();
            }
            if (spots.isEmpty()) {
                break;
            }
            String city = byId.get(spots.get(0).get("id")).cityName();
            out.add(new PlanDay(day, city, spots,
                    CITY_FOODS.getOrDefault(cityId, "当地特色美食"),
                    stubReason(theme, day, city)));
        }
        return out;
    }

    private List<String> pickPool(List<String> tags) {
        Set<String> picked = new HashSet<>();
        List<String> ordered = new ArrayList<>();
        merge(ordered, picked, tags != null && tags.stream().anyMatch(t -> t.contains("红色")) ? THEME_POOL_RED : List.of());
        merge(ordered, picked, tags != null && tags.stream().anyMatch(t -> t.contains("海滨") || t.contains("海")) ? THEME_POOL_SEA : List.of());
        merge(ordered, picked, tags != null && tags.stream().anyMatch(t -> t.contains("山水")) ? THEME_POOL_SCENERY : List.of());
        merge(ordered, picked, tags != null && tags.stream().anyMatch(t -> t.contains("美食")) ? THEME_POOL_FOOD : List.of());
        if (ordered.isEmpty()) {
            return THEME_POOL_DEFAULT;
        }
        return ordered;
    }

    private void merge(List<String> ordered, Set<String> picked, List<String> pool) {
        for (String id : pool) {
            if (picked.add(id)) {
                ordered.add(id);
            }
        }
    }

    private String themeLabel(List<String> tags) {
        if (tags == null || tags.isEmpty()) {
            return "四城精华";
        }
        return String.join("·", tags);
    }

    private String stubReason(String theme, int day, String city) {
        return switch (day) {
            case 1 -> "以「" + theme + "」主题开门首站，" + city + "的招牌体验先安排上";
            case 2 -> "深度漫游第二天，节奏放缓，把" + city + "的看点看透";
            default -> "行程第" + day + "天，" + city + "继续走起，避免走马观花";
        };
    }
}
