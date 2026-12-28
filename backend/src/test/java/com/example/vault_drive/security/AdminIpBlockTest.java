package com.example.vault_drive.security;

import com.example.vault_drive.entity.SecurityLog;
import com.example.vault_drive.entity.User;
import com.example.vault_drive.repository.*;
import com.example.vault_drive.service.IpBlockService;
import jakarta.servlet.Filter;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.time.LocalDateTime;
import java.util.stream.IntStream;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
class AdminIpBlockTest {
    static final String IP = "192.0.2.51";
    static final String API = "/api/admin/blocked-ips";
    @Autowired IpBlockService service;
    @Autowired IpBlockRepository blocks;
    @Autowired SecurityLogRepository logs;
    @Autowired UserRepository users;
    @Autowired SecurityMetricsFilter filter;
    @Autowired JwtTokenProvider tokens;
    @Autowired WebApplicationContext context;
    MockMvc mvc;

    @BeforeEach void prepare() {
        blocks.deleteAll();
        logs.deleteAll();
        mvc = MockMvcBuilders.webAppContextSetup(context)
                .addFilters(filter, context.getBean("springSecurityFilterChain", Filter.class)).build();
    }

    private SecurityLog event(String type) {
        return new SecurityLog(IP, type, "deny", "CAO");
    }

    private void lock() {
        for (String type : new String[]{"SQLi", "XSS", "SQLi", "Path Traversal", "XSS"})
            service.record(event(type));
    }

    @Test void noExpiryAndManualReset() {
        for (int i = 0; i < 5; i++) {
            var old = event("SQLi");
            old.setDetectedAt(LocalDateTime.now().minusDays(2));
            service.record(old);
        }
        assertTrue(service.isBlocked(IP));
        assertFalse(service.isBlocked("192.0.2.52"));
        var id = service.active().get(0).getId();
        assertTrue(service.unblock(id, "admin@example.org"));
        assertFalse(service.unblock(id, "admin@example.org"));
        assertFalse(service.isBlocked(IP));
    }

    @Test void ignoresOldAndFloodEvents() {
        var old = event("XSS");
        old.setDetectedAt(LocalDateTime.now().minusMinutes(11));
        service.record(old);
        service.record(event("HTTP Flood (DDoS)"));
        for (int i = 0; i < 4; i++) service.record(event("SQLi"));
        assertFalse(service.isBlocked(IP));
        service.record(event("Path Traversal"));
        assertTrue(service.isBlocked(IP));
    }

    @Test void concurrentViolationsCreateOneBlock() {
        IntStream.range(0, 8).parallel().forEach(i -> service.record(event("XSS")));
        assertEquals(1, service.active().size());
    }

    @Test void filterCountsContentViolationsAndIgnoresUntrustedHeaders() throws Exception {
        for (int i = 0; i < 5; i++) {
            mvc.perform(get("/api/files").header("X-Real-IP", "192.0.2.99")
                    .with(req -> {
                        req.setRemoteAddr(IP);
                        req.setQueryString("q=../");
                        return req;
                    })).andExpect(status().isForbidden());
        }
        assertTrue(service.isBlocked(IP));
        assertFalse(service.isBlocked("192.0.2.99"));
        assertEquals("Path Traversal", service.active().get(0).getTriggerType());
    }

    @Test void denyNonAdminAndAnonymous() throws Exception {
        lock();
        var id = service.active().get(0).getId();
        var token = "Bearer " + tokens.generateToken("user@example.org", "ROLE_USER");
        mvc.perform(get(API)).andExpect(status().is4xxClientError());
        mvc.perform(get(API).header("Authorization", token)).andExpect(status().isForbidden());
        mvc.perform(delete(API + "/" + id).header("Authorization", token)).andExpect(status().isForbidden());
        assertTrue(service.isBlocked(IP));
    }

    @Test void signedInAdminCanRecoverAndAuditSameIp() throws Exception {
        var admin = new User();
        admin.setEmail("soc-admin@example.org");
        admin.setPassword("unused");
        admin.setRole("ROLE_ADMIN");
        users.save(admin);
        var bearer = "Bearer " + tokens.generateToken(admin.getEmail(), admin.getRole());
        lock();
        var id = service.active().get(0).getId();
        mvc.perform(get("/api/files").with(req -> {req.setRemoteAddr(IP); return req;}))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.error").exists());
        mvc.perform(get(API).header("Authorization", bearer).with(req -> {req.setRemoteAddr(IP); return req;}))
                .andExpect(status().isOk()).andExpect(jsonPath("$[0].ip").value(IP));
        mvc.perform(delete(API + "/" + id).header("Authorization", bearer)
                .with(req -> {req.setRemoteAddr(IP); return req;})).andExpect(status().isNoContent());
        assertTrue(logs.findAll().stream().anyMatch(l -> "IP_UNBLOCKED".equals(l.getType())
                && admin.getEmail().equals(l.getAdminEmail())));
        for (int i = 0; i < 4; i++) service.record(event("SQLi"));
        assertFalse(service.isBlocked(IP));
        service.record(event("SQLi"));
        assertTrue(service.isBlocked(IP));
        mvc.perform(delete(API + "/" + id).header("Authorization", bearer)).andExpect(status().isNotFound());
        assertTrue(service.isBlocked(IP));
    }
}
