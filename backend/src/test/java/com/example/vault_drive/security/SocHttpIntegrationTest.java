package com.example.vault_drive.security;

import com.example.vault_drive.dto.LoginRequest;
import com.example.vault_drive.dto.RegisterRequest;
import com.example.vault_drive.entity.SecurityLog;
import com.example.vault_drive.repository.SecurityLogRepository;
import com.example.vault_drive.service.AuthService;
import io.micrometer.core.instrument.MeterRegistry;
import jakarta.mail.Multipart;
import jakarta.mail.Part;
import jakarta.mail.internet.MimeMessage;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import java.net.URI;
import java.net.http.*;
import java.time.*;
import java.util.concurrent.*;
import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "server.address=127.0.0.1", "spring.jpa.show-sql=false",
        "spring.datasource.url=jdbc:h2:mem:soc_http;DB_CLOSE_DELAY=-1;MODE=MSSQLServer",
        "app.mail.enabled=true", "spring.mail.username=test@example.invalid",
        "spring.mail.password=unused", "app.frontend-url=http://localhost"
})
class SocHttpIntegrationTest {
    @Autowired SecurityLogRepository logs;
    @Autowired SecurityMetricsFilter filter;
    @Autowired MeterRegistry registry;
    @Autowired AuthService auth;
    @MockitoBean JavaMailSender mail;
    @Value("${local.server.port}") int port;

    private int probe(HttpClient client) throws Exception {
        var url = URI.create("http://127.0.0.1:" + port + "/api/auth/verify-email?token=invalid");
        var request = HttpRequest.newBuilder(url).timeout(Duration.ofSeconds(5)).build();
        return client.send(request, HttpResponse.BodyHandlers.discarding()).statusCode();
    }

    @Test void missingAuthenticationReturns401() throws Exception {
        try (var client = HttpClient.newBuilder().proxy(HttpClient.Builder.NO_PROXY).build()) {
            var url = URI.create("http://127.0.0.1:" + port + "/api/files/search?q=notes");
            var request = HttpRequest.newBuilder(url).timeout(Duration.ofSeconds(5)).build();
            assertEquals(401, client.send(request, HttpResponse.BodyHandlers.discarding()).statusCode());
        }
    }

    @Test void restoredLockExpiresOverHttp() throws Exception {
        try (var client = HttpClient.newBuilder().proxy(HttpClient.Builder.NO_PROXY).build()) {
            assertEquals(400, probe(client));
            var lock = new SecurityLog("127.0.0.1", "SQLi", IpBlockPolicy.LOCK_ACTION, "CAO");
            lock.setDetectedAt(LocalDateTime.now().minusSeconds(295));
            logs.saveAndFlush(lock);
            filter.restoreLogsFromDatabase();
            var gauge = registry.get("vaultdrive_blocked_ips").gauge();
            assertEquals(1, gauge.value());
            assertEquals(403, probe(client));
            Thread.sleep(Duration.between(LocalDateTime.now(), lock.getDetectedAt().plusSeconds(300)).plusMillis(200));
            assertEquals(400, probe(client));
            assertEquals(0, gauge.value());
        }
    }

    private String plainText(Part part) throws Exception {
        if (part.isMimeType("text/plain")) return (String) part.getContent();
        if (part.getContent() instanceof Multipart parts) {
            for (int i = 0; i < parts.getCount(); i++) {
                String text = plainText(parts.getBodyPart(i));
                if (!text.isEmpty()) return text;
            }
        }
        return "";
    }

    @Test void verificationMailEnablesLoginOnce() throws Exception {
        var inbox = new LinkedBlockingQueue<MimeMessage>();
        when(mail.createMimeMessage()).thenAnswer(i -> new JavaMailSenderImpl().createMimeMessage());
        doAnswer(i -> { inbox.add(i.getArgument(0)); return null; }).when(mail).send(any(MimeMessage.class));
        var user = new RegisterRequest();
        user.setEmail("soc@example.invalid");
        user.setFullName("SOC Test");
        user.setPassword(java.util.UUID.randomUUID().toString());
        auth.register(user);
        var login = new LoginRequest();
        login.setEmail(user.getEmail());
        login.setPassword(user.getPassword());
        assertThrows(RuntimeException.class, () -> auth.login(login));
        var message = inbox.poll(10, TimeUnit.SECONDS);
        assertNotNull(message);
        message.saveChanges();
        assertEquals(user.getEmail(), message.getAllRecipients()[0].toString());
        var match = Pattern.compile("/verify-email[?]token=([A-Za-z0-9_-]+)").matcher(plainText(message));
        assertTrue(match.find());
        String token = match.group(1);
        auth.verifyEmail(token);
        assertNotNull(auth.login(login));
        assertThrows(RuntimeException.class, () -> auth.verifyEmail(token));
    }
}
