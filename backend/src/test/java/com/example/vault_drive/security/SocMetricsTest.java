package com.example.vault_drive.security;

import com.example.vault_drive.config.UploadMetricsService;
import com.example.vault_drive.controller.UploadController;
import com.example.vault_drive.entity.SecurityLog;
import com.example.vault_drive.entity.User;
import com.example.vault_drive.repository.SecurityLogRepository;
import com.example.vault_drive.service.AccessControlService;
import com.example.vault_drive.service.UploadService;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class SocMetricsTest {
    private final SimpleMeterRegistry metrics = new SimpleMeterRegistry();
    private final SecurityLogRepository logs = mock(SecurityLogRepository.class);
    private final SecurityMetricsFilter filter = new SecurityMetricsFilter(metrics, logs);
    private static final String IP = "192.0.2.71";

    SocMetricsTest() {
        ReflectionTestUtils.setField(filter, "trustedProxy", "");
        when(logs.save(any(SecurityLog.class))).thenAnswer(call -> call.getArgument(0));
    }

    private int request(String uri, String query) throws Exception {
        var request = new MockHttpServletRequest("GET", uri);
        request.setRemoteAddr(IP);
        request.setQueryString(query);
        var response = new MockHttpServletResponse();
        filter.doFilter(request, response, (req, res) -> response.setStatus(204));
        return response.getStatus();
    }

    private double count(String type) {
        return metrics.find("vaultdrive_security_events_total").tags("type", type, "ip", IP)
                .counters().stream().mapToDouble(c -> c.count()).sum();
    }

    @Test void classifiesContentAndCountsOncePerEvent() throws Exception {
        assertEquals(204, request("/api/files", "q=report.pdf"));
        assertEquals(403, request("/api/files", "q=../"));
        assertEquals(403, request("/api/files", "q=javascript%3Avoid%280%29"));
        assertEquals(403, request("/api/files", "q=union%20select"));
        for (String type : List.of("SQLi", "XSS", "Path Traversal")) assertEquals(1, count(type));
        verify(logs, times(3)).save(any(SecurityLog.class));
    }

    @Test void benignSearchTitlesDoNotTriggerAlertsOrLock() throws Exception {
        record Pair(String control, String title, String type) {}
        for (var pair : List.of(
                new Pair("JavaScript bai hoc", "JavaScript: bai hoc", "XSS"),
                new Pair("Lich hoc Update tuan nay", "Lich hoc; Update tuan nay", "SQLi"),
                new Pair("Lich su boot ini", "Lich su boot.ini", "Path Traversal"))) {
            String route = "/api/files/search";
            assertEquals(204, request(route, "q=" + org.springframework.web.util.UriUtils
                    .encode(pair.control(), java.nio.charset.StandardCharsets.UTF_8)));
            assertEquals(0, count(pair.type()));
            assertEquals(204, request(route, "q=" + org.springframework.web.util.UriUtils
                    .encode(pair.title(), java.nio.charset.StandardCharsets.UTF_8)));
            assertEquals(0, count(pair.type()));
        }
        verify(logs, never()).save(any(SecurityLog.class));
        assertEquals(0, metrics.get("vaultdrive_blocked_ips").gauge().value());
    }

    @Test void searchStillClassifiesStructuredPatterns() throws Exception {
        String route = "/api/files/search";
        assertEquals(403, request(route, "q=javascript%3Avoid%280%29"));
        assertEquals(403, request(route, "q=%3B%20UPDATE%20example%20SET"));
        assertEquals(403, request(route, "q=folder%2Fboot.ini"));
        for (String type : List.of("SQLi", "XSS", "Path Traversal")) assertEquals(1, count(type));
        verify(logs, times(3)).save(any(SecurityLog.class));
    }

    @Test void contextualRulesApplyAcrossRoutesAndParameters() throws Exception {
        assertEquals(204, request("/api/files/search", "q=notes&other=javascript%3A"));
        assertEquals(204, request("/api/files", "q=boot.ini"));
        assertEquals(204, request("/api/auth/verify-email", "note=JavaScript%3A%20bai%201"));
        assertEquals(204, request("/api/folders/Lich%20hoc%3B%20Update%20tuan%20nay", ""));
        verify(logs, never()).save(any(SecurityLog.class));
        assertEquals(403, request("/api/files/search", "q=notes&q=..%2F"));
    }

    private int post(String contentType, String body) throws Exception {
        var request = new MockHttpServletRequest("POST", "/api/folders");
        request.setRemoteAddr(IP);
        request.setContentType(contentType);
        request.setContent(body.getBytes(java.nio.charset.StandardCharsets.UTF_8));
        var response = new MockHttpServletResponse();
        filter.doFilter(request, response, (req, res) -> response.setStatus(204));
        return response.getStatus();
    }

    @Test void contextualRulesApplyToJsonAndFormBodies() throws Exception {
        String json = "application/json";
        String form = "application/x-www-form-urlencoded";
        for (String title : List.of("JavaScript: bai hoc", "Lich hoc; Update tuan nay", "Lich su boot.ini")) {
            assertEquals(204, post(json, "{\"name\":\"" + title + "\"}"));
            assertEquals(204, post(form, "name=" + java.net.URLEncoder.encode(title, java.nio.charset.StandardCharsets.UTF_8)));
        }
        verify(logs, never()).save(any(SecurityLog.class));
        assertEquals(403, post(json, "{\"name\":\"javascript:void(0)\"}"));
        assertEquals(403, post(form, "name=%3B+UPDATE+example+SET"));
        assertEquals(403, post(json, "{\"name\":\"folder/boot.ini\"}"));
        for (String type : List.of("SQLi", "XSS", "Path Traversal")) assertEquals(1, count(type));
    }

    @Test void rateLimitRecordsOnlyFirstExcessInEachBucket() throws Exception {
        // Start immediately below the two limits. No network traffic is generated.
        for (String name : List.of("normalRequestCounts", "uploadRequestCounts")) {
            boolean upload = name.startsWith("upload");
            String uri = upload ? "/api/uploads/init" : "/api/files";
            @SuppressWarnings("unchecked")
            var counts = (Map<String, AtomicInteger>) ReflectionTestUtils.getField(filter, name);
            counts.put(IP, new AtomicInteger(upload ? 2999 : 39));
            ReflectionTestUtils.setField(filter, "windowStart", System.currentTimeMillis());
            assertEquals(204, request(uri, ""));
            assertEquals(429, request(uri, ""));
            assertEquals(429, request(uri, ""));
        }
        assertEquals(2, count("HTTP Flood (DDoS)"));
        ReflectionTestUtils.setField(filter, "windowStart", 0L);
        assertEquals(204, request("/api/files", ""));
    }

    @Test void reloadingTheSameRowsDoesNotDoubleCount() {
        var a = new SecurityLog(IP, "XSS", "deny", "high");
        a.setId(1L);
        var b = new SecurityLog(IP, "XSS", "deny", "high");
        b.setId(2L);
        b.setDetectedAt(a.getDetectedAt());
        when(logs.findAll()).thenReturn(List.of(a,b));
        filter.restoreLogsFromDatabase();
        filter.restoreLogsFromDatabase();
        assertEquals(2, count("XSS"));
    }

    @Test void acceptedChunkAddsItsExactSize() {
        var monitor = new UploadMetricsService(metrics);
        assertEquals(0, metrics.get("vaultdrive_upload").counter().count());
        var access = mock(AccessControlService.class);
        var user = new User();
        when(access.getCurrentUser()).thenReturn(user);
        var service = mock(UploadService.class);
        var controller = new UploadController(service, access, monitor);
        var part = new MockMultipartFile("file", new byte[4096]);
        controller.uploadChunk("session", 0, part, null);
        verify(service).uploadChunk(user, "session", 0, part);
        assertEquals(4096, metrics.get("vaultdrive_upload_bytes").counter().count());
        doThrow(new IllegalStateException("Rejected test chunk")).when(service).uploadChunk(user, "session", 1, part);
        assertThrows(IllegalStateException.class, () -> controller.uploadChunk("session", 1, part, null));
        assertEquals(4096, metrics.get("vaultdrive_upload_bytes").counter().count());
        assertEquals(2, metrics.get("vaultdrive_upload").counter().count());
        assertEquals(1, metrics.get("vaultdrive_upload_success").counter().count());
        assertEquals(0, metrics.get("vaultdrive_hash_check").counter().count());
    }

    @Test void checksSha256BeforeAcceptingBytes() {
        var service = mock(UploadService.class);
        var controller = new UploadController(service, mock(AccessControlService.class), new UploadMetricsService(metrics));
        var part = new MockMultipartFile("file", new byte[]{97,98,99});
        controller.uploadChunk("s", 0, part, "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
        assertThrows(IllegalArgumentException.class, () -> controller.uploadChunk("s", 1, part, "0".repeat(64)));
        assertThrows(IllegalArgumentException.class, () -> controller.uploadChunk("s", 2, part, "invalid"));
        verify(service).uploadChunk(null, "s", 0, part);
        verifyNoMoreInteractions(service);
        assertEquals(2, metrics.get("vaultdrive_hash_check").counter().count());
        assertEquals(1, metrics.get("vaultdrive_hash_pass").counter().count());
        assertEquals(3, metrics.get("vaultdrive_upload_bytes").counter().count());
    }

    @Test void activeGaugeCountsOnlyCurrentBlocks() throws Exception {
        var gauge = metrics.get("vaultdrive_blocked_ips").gauge();
        assertEquals(0, gauge.value());
        for (int i = 1; i <= 6; i++) {
            var request = new MockHttpServletRequest("GET", "/api/files");
            request.setRemoteAddr(IP);
            request.setQueryString("q=javascript%3Avoid%280%29");
            var response = new MockHttpServletResponse();
            filter.doFilter(request, response, (req, res) -> fail("Expected rejection"));
            assertEquals(403, response.getStatus());
            assertEquals(i == 5 ? "1" : null, response.getHeader("X-VaultDrive-Lock"));
        }
        assertEquals(1, gauge.value());
        var policy = (IpBlockPolicy) ReflectionTestUtils.getField(filter, "policy");
        assertEquals(0, policy.activeCount(java.time.LocalDateTime.now().plusMinutes(5)));
        assertEquals(0, gauge.value());
    }
}
