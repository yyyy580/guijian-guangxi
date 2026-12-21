package com.guijian.guangxi.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.guijian.guangxi.service.ContentService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * 内容层只读接口（MUST-12 / CT-02）：cities、foods、attractions/{attractionId}、geojson/{name}。
 *
 * <p>内容目录不存在、文件缺失或 JSON 损坏统一返回 404 {@code CONTENT_NOT_FOUND}（EXT-09），
 * 不返回 5xx；404 响应体为 {@code ErrorEnvelope} 的 {code, message, requestId}，
 * 成功响应直接回传内容 JSON（Jackson 序列化）。</p>
 */
@RestController
@RequestMapping("/api")
public class ContentController {

    private final ContentService contentService;

    public ContentController(ContentService contentService) {
        this.contentService = contentService;
    }

    @GetMapping("/cities")
    public ResponseEntity<Object> cities(HttpServletRequest httpRequest) {
        return okOrNotFound(contentService.listCities(), httpRequest);
    }

    @GetMapping("/foods")
    public ResponseEntity<Object> foods(HttpServletRequest httpRequest) {
        return okOrNotFound(contentService.listFoods(), httpRequest);
    }

    @GetMapping("/attractions/{attractionId}")
    public ResponseEntity<Object> attraction(@PathVariable String attractionId, HttpServletRequest httpRequest) {
        return okOrNotFound(contentService.getAttraction(attractionId), httpRequest);
    }

    @GetMapping("/geojson/{name}")
    public ResponseEntity<Object> geojson(@PathVariable String name, HttpServletRequest httpRequest) {
        return okOrNotFound(contentService.getGeoJson(name), httpRequest);
    }

    private static ResponseEntity<Object> okOrNotFound(Optional<JsonNode> content, HttpServletRequest httpRequest) {
        if (content.isEmpty()) {
            Map<String, Object> body = Map.of(
                    "code", "CONTENT_NOT_FOUND",
                    "message", "内容不存在。",
                    "requestId", requestId(httpRequest));
            return ResponseEntity.status(404).body(body);
        }
        return ResponseEntity.ok(content.get());
    }

    private static String requestId(HttpServletRequest httpRequest) {
        Object value = httpRequest.getAttribute("requestId");
        return value instanceof String text && !text.isBlank() ? text : UUID.randomUUID().toString();
    }
}
