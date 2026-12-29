package com.example.vault_drive.security;

import com.example.vault_drive.entity.SecurityLog;
import com.example.vault_drive.repository.SecurityLogRepository;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
@Transactional
class SocRecoveryIntegrationTest {
    @Autowired SecurityLogRepository logs;

    private int status(SecurityMetricsFilter filter, String ip, String uri) throws Exception {
        var request = new MockHttpServletRequest("GET", uri);
        request.setRemoteAddr(ip);
        var response = new MockHttpServletResponse();
        filter.doFilter(request, response, (req, res) -> response.setStatus(204));
        return response.getStatus();
    }

    @Test void restoreActiveBlockOnlyAndKeepMetricsReadable() throws Exception {
        var active = new SecurityLog("192.0.2.31", "SQLi", IpBlockPolicy.LOCK_ACTION, "CAO");
        active.setDetectedAt(LocalDateTime.now().minusMinutes(4));
        var expired = new SecurityLog("192.0.2.32", "XSS", IpBlockPolicy.LOCK_ACTION, "CAO");
        expired.setDetectedAt(LocalDateTime.now().minusMinutes(6));
        logs.saveAndFlush(active);
        logs.saveAndFlush(expired);
        var registry = new SimpleMeterRegistry();
        var filter = new SecurityMetricsFilter(registry, logs);
        filter.restoreLogsFromDatabase();
        assertEquals(1, registry.get("vaultdrive_blocked_ips").gauge().value());
        assertEquals(403, status(filter, active.getIp(), "/api/files"));
        assertEquals(204, status(filter, expired.getIp(), "/api/files"));
        assertEquals(204, status(filter, active.getIp(), "/actuator/prometheus"));
        assertEquals(1, registry.get("vaultdrive_security_events_total")
                .tags("ip", active.getIp(), "type", "SQLi").counter().count());
    }

    @Test void newEventIsPersistedAndNotCountedTwiceAfterReload() throws Exception {
        var registry = new SimpleMeterRegistry();
        var filter = new SecurityMetricsFilter(registry, logs);
        String ip = "192.0.2.33";
        var request = new MockHttpServletRequest("GET", "/api/files");
        request.setRemoteAddr(ip);
        request.setQueryString("q=../");
        var response = new MockHttpServletResponse();
        filter.doFilter(request, response, (req, res) -> fail("Rejected request reached handler"));
        assertEquals(403, response.getStatus());
        logs.flush();
        var events = logs.findAll().stream().filter(e -> ip.equals(e.getIp())).toList();
        assertEquals(1, events.size());
        assertEquals("Path Traversal", events.get(0).getType());
        assertNotNull(events.get(0).getDetectedAt());
        filter.restoreLogsFromDatabase();
        assertEquals(1, registry.get("vaultdrive_security_events_total")
                .tags("ip", ip, "type", "Path Traversal").counter().count());
        assertEquals(0, registry.get("vaultdrive_blocked_ips").gauge().value());
    }
}
