package com.example.vault_drive.security;

import com.example.vault_drive.entity.SecurityLog;
import com.example.vault_drive.repository.SecurityLogRepository;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.util.ReflectionTestUtils;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.IntStream;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.any;

class IpBlockPolicyTest {
    final IpBlockPolicy policy = new IpBlockPolicy();
    final LocalDateTime now = LocalDateTime.of(2026, 1, 1, 12, 0);

    @Test void mixedViolationsExpireAndReset() {
        for (String type : List.of("SQLi", "XSS", "Path Traversal", "SQLi", "HTTP Flood (DDoS)"))
            policy.record("a", type, "deny", now);
        assertFalse(policy.blocked("a", now));
        assertEquals(IpBlockPolicy.LOCK_ACTION, policy.record("a", "XSS", "deny", now));
        assertFalse(policy.blocked("b", now));
        assertTrue(policy.blocked("a", now.plusSeconds(299)));
        assertFalse(policy.blocked("a", now.plusMinutes(5)));
        assertEquals("deny", policy.record("a", "XSS", "deny", now.plusMinutes(5)));
    }

    @Test void rollingWindowExcludesOldAttempts() {
        for (int i = 0; i < 5; i++) policy.record("a", "SQLi", "deny", now.plusMinutes(i * 3));
        assertFalse(policy.blocked("a", now.plusMinutes(12)));
        policy.record("a", "XSS", "deny", now.plusMinutes(12));
        assertTrue(policy.blocked("a", now.plusMinutes(12)));
    }

    @Test void restartDoesNotExtendBlock() {
        policy.restore("a", IpBlockPolicy.LOCK_ACTION, now.minusMinutes(4), now);
        policy.restore("b", IpBlockPolicy.LOCK_ACTION, now.minusMinutes(5), now);
        assertTrue(policy.blocked("a", now));
        assertFalse(policy.blocked("b", now));
        assertFalse(policy.blocked("a", now.plusMinutes(1)));
    }

    @Test void concurrentEventsProduceOneLock() {
        assertEquals(1, IntStream.range(0, 20).parallel()
                .mapToObj(i -> policy.record("a", "XSS", "deny", now))
                .filter(IpBlockPolicy.LOCK_ACTION::equals).count());
    }

    private int send(SecurityMetricsFilter filter, String peer, String client, String query) throws Exception {
        var request = new MockHttpServletRequest("GET", "/api/files");
        request.setRemoteAddr(peer);
        request.addHeader("X-Real-IP", client);
        request.setQueryString(query);
        var response = new MockHttpServletResponse();
        filter.doFilter(request, response, (req, res) -> response.setStatus(204));
        return response.getStatus();
    }

    @Test void filterBlocksThenRestoresFromSavedLogs() throws Exception {
        var repo = mock(SecurityLogRepository.class);
        var logs = new ArrayList<SecurityLog>();
        when(repo.save(any(SecurityLog.class))).thenAnswer(call -> {
            SecurityLog log = call.getArgument(0);
            logs.add(log);
            log.setId((long) logs.size());
            return log;
        });
        when(repo.findAll()).thenReturn(logs);
        var filter = new SecurityMetricsFilter(new SimpleMeterRegistry(), repo);
        ReflectionTestUtils.setField(filter, "trustedProxy", "127.0.0.1");
        for (int i = 0; i < 5; i++) {
            assertEquals(204, send(filter, "127.0.0.1", "192.0.2.1", "q=ok"));
            assertEquals(403, send(filter, "127.0.0.1", "192.0.2.1", "q=../"));
        }
        assertEquals(IpBlockPolicy.LOCK_ACTION, logs.get(4).getAction());
        assertEquals(403, send(filter, "127.0.0.1", "192.0.2.1", "q=ok"));
        assertEquals(204, send(filter, "192.0.2.2", "192.0.2.1", "q=ok"));
        var restarted = new SecurityMetricsFilter(new SimpleMeterRegistry(), repo);
        restarted.restoreLogsFromDatabase();
        assertEquals(403, send(restarted, "192.0.2.1", "192.0.2.2", "q=ok"));
    }
}
