package com.example.vault_drive.service;

import com.example.vault_drive.dto.AuthResponse;
import com.example.vault_drive.dto.ForgotPasswordRequest;
import com.example.vault_drive.dto.LoginRequest;
import com.example.vault_drive.dto.RegisterRequest;
import com.example.vault_drive.dto.ResetPasswordRequest;
import com.example.vault_drive.entity.EmailVerificationToken;
import com.example.vault_drive.entity.PasswordResetToken;
import com.example.vault_drive.entity.StoragePlan;
import com.example.vault_drive.entity.User;
import com.example.vault_drive.entity.UserStorage;
import com.example.vault_drive.repository.EmailVerificationTokenRepository;
import com.example.vault_drive.repository.PasswordResetTokenRepository;
import com.example.vault_drive.repository.StoragePlanRepository;
import com.example.vault_drive.repository.UserRepository;
import com.example.vault_drive.repository.UserStorageRepository;
import com.example.vault_drive.security.JwtTokenProvider;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;

@Service
public class AuthService {

    private static final Logger log = LoggerFactory.getLogger(AuthService.class);
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();
    private static final int TOKEN_BYTES = 32;
    private static final DateTimeFormatter CHANGED_AT_FORMATTER =
            DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm:ss");
    private static final ZoneId VIETNAM_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final String FORGOT_PASSWORD_GENERIC_MESSAGE =
            "Nếu email tồn tại trong hệ thống, liên kết đặt lại mật khẩu đã được gửi.";

    private final UserRepository userRepository;
    private final StoragePlanRepository storagePlanRepository;
    private final UserStorageRepository userStorageRepository;
    private final EmailVerificationTokenRepository emailVerificationTokenRepository;
    private final PasswordResetTokenRepository passwordResetTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenProvider tokenProvider;
    private final EmailService emailService;

    @Value("${app.base-url:http://localhost:8080}")
    private String appBaseUrl;

    @Value("${app.frontend-url:http://localhost}")
    private String appFrontendUrl;

    @Value("${app.mail.verification-token-expiry-minutes:1440}")
    private long verificationTokenExpiryMinutes;

    @Value("${app.mail.password-reset-expiry-minutes:15}")
    private long passwordResetExpiryMinutes;

    public AuthService(UserRepository userRepository,
            StoragePlanRepository storagePlanRepository,
            UserStorageRepository userStorageRepository,
            EmailVerificationTokenRepository emailVerificationTokenRepository,
            PasswordResetTokenRepository passwordResetTokenRepository,
            PasswordEncoder passwordEncoder,
            JwtTokenProvider tokenProvider,
            EmailService emailService) {
        this.userRepository = userRepository;
        this.storagePlanRepository = storagePlanRepository;
        this.userStorageRepository = userStorageRepository;
        this.emailVerificationTokenRepository = emailVerificationTokenRepository;
        this.passwordResetTokenRepository = passwordResetTokenRepository;
        this.passwordEncoder = passwordEncoder;
        this.tokenProvider = tokenProvider;
        this.emailService = emailService;
    }

    @Transactional
    public String register(RegisterRequest request) {
        String email = request.getEmail() != null ? request.getEmail().trim().toLowerCase() : "";
        if (email.isBlank()) {
            throw new RuntimeException("Email không được để trống!");
        }
        if (request.getPassword() == null || request.getPassword().isBlank()) {
            throw new RuntimeException("Mật khẩu không được để trống!");
        }
        if (userRepository.existsByEmail(email)) {
            throw new RuntimeException("Email đã được sử dụng!");
        }

        User user = new User();
        user.setEmail(email);
        user.setPassword(passwordEncoder.encode(request.getPassword()));
        user.setFullName(request.getFullName());
        user.setPhone(request.getPhone());
        user.setGender(request.getGender());
        user.setDob(request.getDob());
        user.setRole("ROLE_USER");
        user.setIsEmailVerified(false);

        User savedUser = userRepository.save(user);

        // Khởi tạo dung lượng lưu trữ mặc định
        StoragePlan defaultPlan = storagePlanRepository.findByName("Free Plan")
                .orElseGet(() -> storagePlanRepository.save(
                        new StoragePlan("Free Plan", 10L * 1024 * 1024 * 1024, 0.0)));
        userStorageRepository.save(new UserStorage(savedUser, defaultPlan, 0L));

        // Tạo token xác thực email (lưu SHA-256 hash vào DB, chỉ gửi token gốc qua
        // email)
        String rawToken = generateRawToken();
        String tokenHash = hashToken(rawToken);
        LocalDateTime expiresAt = LocalDateTime.now().plusMinutes(verificationTokenExpiryMinutes);
        emailVerificationTokenRepository.save(new EmailVerificationToken(savedUser, tokenHash, expiresAt));

        String verificationLink = buildVerificationLink(rawToken);
        String recipientEmail = savedUser.getEmail();
        String displayName = (savedUser.getFullName() != null && !savedUser.getFullName().isBlank())
                ? savedUser.getFullName()
                : savedUser.getEmail();

        runAfterCommit(
                () -> emailService.sendRegistrationVerificationEmail(recipientEmail, displayName, verificationLink));
        log.info("Đăng ký tài khoản mới thành công, đã lên lịch gửi email xác thực cho {}", recipientEmail);

        return "Đăng ký tài khoản thành công! Vui lòng kiểm tra email để xác nhận tài khoản.";
    }

    @Transactional
    public String verifyEmail(String rawToken) {
        if (rawToken == null || rawToken.isBlank() || rawToken.length() > 256) {
            throw new RuntimeException("Liên kết xác thực không hợp lệ!");
        }

        String tokenHash = hashToken(rawToken.trim());
        EmailVerificationToken verificationToken = emailVerificationTokenRepository.findByTokenHash(tokenHash)
                .orElseThrow(() -> new RuntimeException("Liên kết xác thực không hợp lệ!"));

        if (verificationToken.isUsed()) {
            throw new RuntimeException("Liên kết xác thực đã được sử dụng!");
        }
        if (verificationToken.isExpired()) {
            throw new RuntimeException("Liên kết xác thực đã hết hạn!");
        }

        LocalDateTime now = LocalDateTime.now();
        verificationToken.setUsedAt(now);
        emailVerificationTokenRepository.save(verificationToken);

        User user = verificationToken.getUser();
        user.setIsEmailVerified(true);
        userRepository.save(user);

        // Vô hiệu hóa các token chưa dùng khác của cùng user (nếu có)
        List<EmailVerificationToken> remainingTokens = emailVerificationTokenRepository.findByUserAndUsedAtIsNull(user);
        for (EmailVerificationToken other : remainingTokens) {
            other.setUsedAt(now);
        }
        if (!remainingTokens.isEmpty()) {
            emailVerificationTokenRepository.saveAll(remainingTokens);
        }

        log.info("Đã xác thực email thành công cho tài khoản {}", user.getEmail());
        return "Xác thực email thành công! Bạn có thể đăng nhập ngay bây giờ.";
    }

    public AuthResponse login(LoginRequest request) {
        String email = request.getEmail() != null ? request.getEmail().trim().toLowerCase() : "";
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new RuntimeException("Email hoặc mật khẩu không chính xác!"));

        if (!passwordEncoder.matches(request.getPassword(), user.getPassword())) {
            throw new RuntimeException("Email hoặc mật khẩu không chính xác!");
        }

        if (Boolean.FALSE.equals(user.getIsEmailVerified())) {
            throw new RuntimeException("Tài khoản chưa được xác thực email. Vui lòng kiểm tra hộp thư để xác nhận!");
        }

        // Tạo JWT Token thật từ thông tin user
        String token = tokenProvider.generateToken(user.getEmail(), user.getRole());

        return new AuthResponse(token, user.getEmail(), user.getRole());
    }

    @Transactional
    public String forgotPassword(ForgotPasswordRequest request) {
        String email = request.getEmail() != null ? request.getEmail().trim().toLowerCase() : "";
        if (email.isBlank()) {
            return FORGOT_PASSWORD_GENERIC_MESSAGE;
        }

        Optional<User> userOptional = userRepository.findByEmail(email);
        if (userOptional.isEmpty()) {
            // Trả về thông báo chung để chống dò email (user enumeration)
            return FORGOT_PASSWORD_GENERIC_MESSAGE;
        }

        User user = userOptional.get();
        LocalDateTime now = LocalDateTime.now();

        // Vô hiệu hóa các token đặt lại mật khẩu cũ chưa dùng của user này
        List<PasswordResetToken> oldTokens = passwordResetTokenRepository.findByUserAndUsedAtIsNull(user);
        for (PasswordResetToken oldToken : oldTokens) {
            oldToken.setUsedAt(now);
        }
        if (!oldTokens.isEmpty()) {
            passwordResetTokenRepository.saveAll(oldTokens);
        }

        // Tạo token mới ngẫu nhiên và chỉ lưu SHA-256 hash vào DB
        String rawToken = generateRawToken();
        String tokenHash = hashToken(rawToken);
        LocalDateTime expiresAt = now.plusMinutes(passwordResetExpiryMinutes);
        passwordResetTokenRepository.save(new PasswordResetToken(user, tokenHash, expiresAt));

        String resetLink = buildPasswordResetLink(rawToken);
        String recipientEmail = user.getEmail();
        String displayName = (user.getFullName() != null && !user.getFullName().isBlank())
                ? user.getFullName()
                : user.getEmail();

        runAfterCommit(() -> emailService.sendPasswordResetEmail(recipientEmail, displayName, resetLink));
        log.info("Đã tạo yêu cầu đặt lại mật khẩu và lên lịch gửi email cho {}", recipientEmail);

        return FORGOT_PASSWORD_GENERIC_MESSAGE;
    }

    @Transactional
    public String resetPassword(ResetPasswordRequest request) {
        String rawToken = request.getToken();
        if (rawToken == null || rawToken.isBlank() || rawToken.length() > 256) {
            throw new RuntimeException("Token đặt lại mật khẩu không hợp lệ!");
        }

        if (request.getNewPassword() == null || request.getNewPassword().length() < 8) {
            throw new RuntimeException("Mật khẩu mới phải có ít nhất 8 ký tự!");
        }

        if (!request.getNewPassword().equals(request.getConfirmPassword())) {
            throw new RuntimeException("Mật khẩu mới và xác nhận mật khẩu không trùng khớp!");
        }

        String tokenHash = hashToken(rawToken.trim());
        PasswordResetToken resetToken = passwordResetTokenRepository.findByTokenHash(tokenHash)
                .orElseThrow(() -> new RuntimeException("Token đặt lại mật khẩu không hợp lệ!"));

        if (resetToken.isUsed()) {
            throw new RuntimeException("Token đặt lại mật khẩu đã được sử dụng!");
        }
        if (resetToken.isExpired()) {
            throw new RuntimeException("Token đặt lại mật khẩu đã hết hạn!");
        }

        LocalDateTime now = LocalDateTime.now();
        User user = resetToken.getUser();
        user.setPassword(passwordEncoder.encode(request.getNewPassword()));
        userRepository.save(user);

        resetToken.setUsedAt(now);
        passwordResetTokenRepository.save(resetToken);

        // Vô hiệu hóa các token đặt lại mật khẩu chưa dùng khác của cùng user (nếu có)
        List<PasswordResetToken> remainingTokens = passwordResetTokenRepository.findByUserAndUsedAtIsNull(user);
        for (PasswordResetToken other : remainingTokens) {
            other.setUsedAt(now);
        }
        if (!remainingTokens.isEmpty()) {
            passwordResetTokenRepository.saveAll(remainingTokens);
        }

        String recipientEmail = user.getEmail();
        String displayName = (user.getFullName() != null && !user.getFullName().isBlank())
                ? user.getFullName()
                : user.getEmail();
        String changedAt = LocalDateTime.now(VIETNAM_ZONE).format(CHANGED_AT_FORMATTER) + " (GMT+7)";

        runAfterCommit(() -> emailService.sendPasswordChangedNotification(recipientEmail, displayName, changedAt));
        log.info("Đã đặt lại mật khẩu thành công cho tài khoản {}", recipientEmail);

        return "Đặt lại mật khẩu thành công! Bạn có thể đăng nhập bằng mật khẩu mới.";
    }

    private String generateRawToken() {
        byte[] bytes = new byte[TOKEN_BYTES];
        SECURE_RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private String hashToken(String rawToken) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hashed = digest.digest(rawToken.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hashed);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("Không hỗ trợ thuật toán SHA-256", ex);
        }
    }

    private String buildVerificationLink(String rawToken) {
        String base = (appFrontendUrl != null && !appFrontendUrl.isBlank()) ? appFrontendUrl.trim()
                : "http://localhost";
        if (base.endsWith("/")) {
            base = base.substring(0, base.length() - 1);
        }
        return base + "/verify-email?token=" + URLEncoder.encode(rawToken, StandardCharsets.UTF_8);
    }

    private String buildPasswordResetLink(String rawToken) {
        String base = (appFrontendUrl != null && !appFrontendUrl.isBlank()) ? appFrontendUrl.trim()
                : "http://localhost";
        if (base.endsWith("/")) {
            base = base.substring(0, base.length() - 1);
        }
        return base + "/reset-password?token=" + URLEncoder.encode(rawToken, StandardCharsets.UTF_8);
    }

    private void runAfterCommit(Runnable action) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    action.run();
                }
            });
        } else {
            action.run();
        }
    }
}
