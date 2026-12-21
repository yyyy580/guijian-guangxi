package com.guijian.guangxi.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Stream;

/**
 * 内容层只读服务（MUST-12 / EXT-09）：读取 {@code app.content.path} 下的 JSON。
 *
 * <p>路径参数与内容根目录一并 normalize 后用 {@code startsWith} 拦截路径穿越；
 * 内容根目录不存在、文件缺失、JSON 解析失败统一返回 {@link Optional#empty()}，
 * 由控制器映射为 404 {@code CONTENT_NOT_FOUND}，不向上抛异常、不返回 5xx。</p>
 */
@Service
public class ContentService {

    private final Path contentRoot;
    private final ObjectMapper objectMapper;

    public ContentService(@Value("${app.content.path:../content}") String contentPath, ObjectMapper objectMapper) {
        this.contentRoot = Paths.get(contentPath).toAbsolutePath().normalize();
        this.objectMapper = objectMapper;
    }

    /** 城市列表：cities.json 的 cities 数组；顶层若直接是数组则原样返回。 */
    public Optional<JsonNode> listCities() {
        return readList("cities.json", "cities");
    }

    /** 美食列表：foods.json 的 foods 数组；顶层若直接是数组则原样返回。 */
    public Optional<JsonNode> listFoods() {
        return readList("foods.json", "foods");
    }

    /** 景点详情：attractions/{attractionId}.json。 */
    public Optional<JsonNode> getAttraction(String attractionId) {
        return readObject("attractions/" + attractionId + ".json");
    }

    /** GeoJSON：geojson/{name}.json。 */
    public Optional<JsonNode> getGeoJson(String name) {
        return readObject("geojson/" + name + ".json");
    }

    /**
     * 全部景点摘要（供 /api/chat 的 sources 事件 items 填充；非真实 RAG 检索）。
     *
     * <p>按文件名排序取前 9 个景点 JSON（§5.4 的 items 长度 0 至 9），抽取 id/name 两个文本字段，
     * 组装为 {@code {attractionId, title}}；目录缺失或列举失败返回空列表，
     * 单个文件缺失/解析失败或字段不全则跳过，不向上抛异常。</p>
     */
    public List<Map<String, String>> listAttractionSummaries() {
        Path dir = contentRoot.resolve("attractions");
        if (!Files.isDirectory(dir)) {
            return List.of();
        }
        try (Stream<Path> files = Files.list(dir)) {
            return files
                    .filter(path -> path.getFileName().toString().endsWith(".json"))
                    .sorted()
                    .limit(9)
                    .map(path -> readObject("attractions/" + path.getFileName()))
                    .flatMap(Optional::stream)
                    .filter(node -> node.path("id").isTextual() && node.path("name").isTextual())
                    .map(node -> Map.of(
                            "attractionId", node.path("id").asText(),
                            "title", node.path("name").asText()))
                    .toList();
        } catch (IOException | RuntimeException e) {
            return List.of();
        }
    }

    private Optional<JsonNode> readList(String fileName, String fieldName) {
        return readObject(fileName).flatMap(root -> {
            if (root.isArray()) {
                return Optional.of(root);
            }
            JsonNode items = root.path(fieldName);
            return items.isArray() ? Optional.of(items) : Optional.empty();
        });
    }

    private Optional<JsonNode> readObject(String relative) {
        try {
            Path target = contentRoot.resolve(relative).normalize();
            if (!target.startsWith(contentRoot) || !Files.isRegularFile(target)) {
                return Optional.empty();
            }
            JsonNode node = objectMapper.readTree(Files.readString(target, StandardCharsets.UTF_8));
            return node == null ? Optional.empty() : Optional.of(node);
        } catch (IOException | RuntimeException e) {
            return Optional.empty();
        }
    }
}
