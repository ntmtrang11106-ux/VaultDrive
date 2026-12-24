package com.example.vault_drive.service;

import jakarta.mail.internet.MimeMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.web.util.HtmlUtils;

import java.nio.charset.StandardCharsets;

@Service
public class EmailService {

    private static final Logger log = LoggerFactory.getLogger(EmailService.class);

    private final ObjectProvider<JavaMailSender> mailSenderProvider;

    @Value("${app.mail.enabled:true}")
    private boolean mailEnabled;

    @Value("${app.mail.from:}")
    private String fromAddress;

    @Value("${spring.mail.username:}")
    private String smtpUsername;

    @Value("${spring.mail.password:}")
    private String smtpPassword;

    public EmailService(ObjectProvider<JavaMailSender> mailSenderProvider) {
        this.mailSenderProvider = mailSenderProvider;
    }

    @Async("mailExecutor")
    public void sendRegistrationVerificationEmail(String toEmail, String username, String verificationTokenOrLink) {
        String safeUsername = escapeHtml(username != null && !username.isBlank() ? username : "bạn");
        String rawValue = verificationTokenOrLink != null ? verificationTokenOrLink.trim() : "";
        boolean isHttpLink = isSafeHttpUrl(rawValue);
        String safeValue = escapeHtml(rawValue);

        String actionBlock;
        String plainAction;
        if (isHttpLink) {
            actionBlock = """
                    <div style="text-align: center; margin: 28px 0;">
                        <a href="%s"
                           style="display: inline-block; background-color: #2563eb; color: #ffffff; text-decoration: none; font-weight: 600; font-size: 15px; padding: 12px 28px; border-radius: 6px;">
                            Xác nhận tài khoản
                        </a>
                    </div>
                    <p style="font-size: 13px; color: #64748b; word-break: break-all;">
                        Nếu nút bên trên không hoạt động, hãy sao chép liên kết sau vào trình duyệt:<br/>
                        <a href="%s" style="color: #2563eb;">%s</a>
                    </p>
                    """.formatted(safeValue, safeValue, safeValue);
            plainAction = "Vui lòng mở liên kết sau để xác nhận tài khoản:\n" + rawValue;
        } else {
            actionBlock = """
                    <div style="text-align: center; margin: 28px 0;">
                        <div style="display: inline-block; background-color: #f1f5f9; border: 1px solid #cbd5e1; color: #0f172a; font-family: monospace; font-size: 18px; font-weight: 700; letter-spacing: 2px; padding: 14px 24px; border-radius: 6px; word-break: break-all;">
                            %s
                        </div>
                    </div>
                    """.formatted(safeValue);
            plainAction = "Mã xác nhận tài khoản của bạn là: " + rawValue;
        }

        String subject = "[VaultDrive] Xác nhận địa chỉ email đăng ký tài khoản";
        String bodyHtml = """
                <p style="margin: 0 0 16px;">Xin chào <strong>%s</strong>,</p>
                <p style="margin: 0 0 16px;">Cảm ơn bạn đã đăng ký tài khoản tại <strong>VaultDrive</strong>. Vui lòng xác nhận địa chỉ email của bạn để kích hoạt tài khoản và bắt đầu sử dụng dịch vụ.</p>
                %s
                <p style="font-size: 13px; color: #64748b; margin: 20px 0 0;">
                    Liên kết/mã xác nhận sẽ tự động hết hạn theo chính sách bảo mật của hệ thống. Nếu bạn không thực hiện yêu cầu đăng ký này, vui lòng bỏ qua email này.
                </p>
                """.formatted(safeUsername, actionBlock);

        String plainText = "Xin chào " + sanitizePlainText(username != null && !username.isBlank() ? username : "bạn")
                + ",\n\nCảm ơn bạn đã đăng ký tài khoản tại VaultDrive.\n\n"
                + plainAction
                + "\n\nNếu bạn không thực hiện yêu cầu đăng ký này, vui lòng bỏ qua email này.";

        sendHtmlEmail(toEmail, subject, plainText, wrapTemplate("Xác nhận tài khoản VaultDrive", bodyHtml));
    }

    @Async("mailExecutor")
    public void sendPasswordChangedNotification(String toEmail, String username, String changedAt) {
        String safeUsername = escapeHtml(username != null && !username.isBlank() ? username : "bạn");
        String safeChangedAt = escapeHtml(changedAt != null && !changedAt.isBlank() ? changedAt : "vừa xong");

        String subject = "[VaultDrive] Cảnh báo bảo mật: Mật khẩu của bạn đã được thay đổi";
        String bodyHtml = """
                <p style="margin: 0 0 16px;">Xin chào <strong>%s</strong>,</p>
                <p style="margin: 0 0 16px;">Chúng tôi thông báo rằng mật khẩu cho tài khoản <strong>VaultDrive</strong> của bạn đã được thay đổi thành công vào lúc:</p>
                <div style="background-color: #f8fafc; border-left: 4px solid #2563eb; padding: 12px 16px; margin: 0 0 20px; font-weight: 600; color: #0f172a;">
                    %s
                </div>
                <div style="background-color: #fef2f2; border: 1px solid #fecaca; border-radius: 6px; padding: 14px 16px; color: #991b1b; font-size: 14px;">
                    <strong>Cảnh báo bảo mật:</strong> Nếu <strong>KHÔNG PHẢI BẠN</strong> thực hiện thay đổi này, vui lòng liên hệ quản trị viên VaultDrive ngay lập tức để được hỗ trợ khóa tài khoản và bảo vệ dữ liệu của bạn.
                </div>
                <p style="font-size: 13px; color: #64748b; margin: 20px 0 0;">
                    Nếu chính bạn đã đổi mật khẩu, bạn có thể bỏ qua thông báo này.
                </p>
                """.formatted(safeUsername, safeChangedAt);

        String plainText = "Xin chào " + sanitizePlainText(username != null && !username.isBlank() ? username : "bạn")
                + ",\n\nMật khẩu tài khoản VaultDrive của bạn đã được thay đổi thành công vào lúc: "
                + sanitizePlainText(changedAt != null && !changedAt.isBlank() ? changedAt : "vừa xong")
                + ".\n\nCẢNH BÁO: Nếu KHÔNG PHẢI BẠN thực hiện thay đổi này, vui lòng liên hệ quản trị viên VaultDrive ngay lập tức.";

        sendHtmlEmail(toEmail, subject, plainText, wrapTemplate("Thông báo thay đổi mật khẩu", bodyHtml));
    }

    @Async("mailExecutor")
    public void sendPasswordResetEmail(String toEmail, String username, String resetLinkOrOtp) {
        String safeUsername = escapeHtml(username != null && !username.isBlank() ? username : "bạn");
        String rawValue = resetLinkOrOtp != null ? resetLinkOrOtp.trim() : "";
        boolean isHttpLink = isSafeHttpUrl(rawValue);
        String safeValue = escapeHtml(rawValue);

        String actionBlock;
        String plainAction;
        if (isHttpLink) {
            actionBlock = """
                    <div style="text-align: center; margin: 28px 0;">
                        <a href="%s"
                           style="display: inline-block; background-color: #2563eb; color: #ffffff; text-decoration: none; font-weight: 600; font-size: 15px; padding: 12px 28px; border-radius: 6px;">
                            Đặt lại mật khẩu
                        </a>
                    </div>
                    <p style="font-size: 13px; color: #64748b; word-break: break-all;">
                        Nếu nút bên trên không hoạt động, hãy sao chép liên kết sau vào trình duyệt:<br/>
                        <a href="%s" style="color: #2563eb;">%s</a>
                    </p>
                    """.formatted(safeValue, safeValue, safeValue);
            plainAction = "Vui lòng mở liên kết sau để đặt lại mật khẩu:\n" + rawValue;
        } else {
            actionBlock = """
                    <div style="text-align: center; margin: 28px 0;">
                        <div style="display: inline-block; background-color: #f1f5f9; border: 1px solid #cbd5e1; color: #0f172a; font-family: monospace; font-size: 20px; font-weight: 700; letter-spacing: 3px; padding: 14px 24px; border-radius: 6px; word-break: break-all;">
                            %s
                        </div>
                    </div>
                    """.formatted(safeValue);
            plainAction = "Mã đặt lại mật khẩu của bạn là: " + rawValue;
        }

        String subject = "[VaultDrive] Yêu cầu đặt lại mật khẩu";
        String bodyHtml = """
                <p style="margin: 0 0 16px;">Xin chào <strong>%s</strong>,</p>
                <p style="margin: 0 0 16px;">Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản <strong>VaultDrive</strong> của bạn.</p>
                %s
                <div style="background-color: #fffbeb; border: 1px solid #fde68a; border-radius: 6px; padding: 12px 16px; color: #92400e; font-size: 14px; margin: 20px 0;">
                    <strong>Lưu ý bảo mật:</strong> Liên kết/mã đặt lại mật khẩu này chỉ có hiệu lực trong <strong>15 phút</strong> và chỉ sử dụng được một lần.
                </div>
                <p style="font-size: 13px; color: #64748b; margin: 16px 0 0;">
                    Nếu bạn <strong>không phải người gửi yêu cầu</strong> này, vui lòng bỏ qua email này — mật khẩu hiện tại của bạn vẫn an toàn và không thay đổi.
                </p>
                """.formatted(safeUsername, actionBlock);

        String plainText = "Xin chào " + sanitizePlainText(username != null && !username.isBlank() ? username : "bạn")
                + ",\n\nChúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản VaultDrive của bạn.\n\n"
                + plainAction
                + "\n\nLƯU Ý: Liên kết/mã này chỉ có hiệu lực trong 15 phút và chỉ dùng được một lần."
                + "\nNếu bạn KHÔNG thực hiện yêu cầu này, vui lòng bỏ qua email — mật khẩu hiện tại của bạn vẫn an toàn.";

        sendHtmlEmail(toEmail, subject, plainText, wrapTemplate("Đặt lại mật khẩu VaultDrive", bodyHtml));
    }

    @Async("mailExecutor")
    public void sendGeneralNotification(String toEmail, String subject, String content) {
        String cleanSubject = sanitizeHeader(subject != null && !subject.isBlank() ? subject : "Thông báo từ VaultDrive");
        String safeSubject = escapeHtml(cleanSubject);
        String safeContent = escapeHtml(content != null ? content : "")
                .replace("\r\n", "\n")
                .replace("\r", "\n")
                .replace("\n", "<br/>");

        String bodyHtml = """
                <div style="margin: 0 0 16px; line-height: 1.65;">
                    %s
                </div>
                <p style="font-size: 13px; color: #64748b; margin: 24px 0 0;">
                    Đây là email tự động từ hệ thống VaultDrive. Vui lòng không trả lời trực tiếp email này.
                </p>
                """.formatted(safeContent);

        sendHtmlEmail(toEmail, cleanSubject, sanitizePlainText(content != null ? content : ""), wrapTemplate(safeSubject, bodyHtml));
    }

    private void sendHtmlEmail(String toEmail, String subject, String plainText, String htmlContent) {
        if (!mailEnabled) {
            log.info("Tính năng gửi email đang tắt (app.mail.enabled=false). Bỏ qua email tới {}", sanitizeHeader(toEmail));
            return;
        }

        if (toEmail == null || toEmail.isBlank() || containsCrlf(toEmail)) {
            log.warn("Địa chỉ email người nhận không hợp lệ, hủy gửi mail.");
            return;
        }

        if (smtpUsername == null || smtpUsername.isBlank() || smtpPassword == null || smtpPassword.isBlank()) {
            log.warn("Chưa cấu hình biến môi trường MAIL_USERNAME/MAIL_PASSWORD. Bỏ qua gửi email '{}' tới {}",
                    sanitizeHeader(subject), sanitizeHeader(toEmail));
            return;
        }

        JavaMailSender mailSender = mailSenderProvider.getIfAvailable();
        if (mailSender == null) {
            log.warn("Không tìm thấy bean JavaMailSender. Bỏ qua gửi email tới {}", sanitizeHeader(toEmail));
            return;
        }

        String sender = (fromAddress != null && !fromAddress.isBlank()) ? fromAddress.trim() : smtpUsername.trim();
        if (containsCrlf(sender)) {
            log.warn("Địa chỉ email người gửi không hợp lệ, hủy gửi mail.");
            return;
        }

        try {
            MimeMessage mimeMessage = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(mimeMessage, true, StandardCharsets.UTF_8.name());
            helper.setFrom(sender);
            helper.setTo(toEmail.trim());
            helper.setSubject(sanitizeHeader(subject));
            helper.setText(plainText, htmlContent);

            mailSender.send(mimeMessage);
            log.info("Đã gửi email thành công tới {}", toEmail.trim());
        } catch (Exception ex) {
            log.error("Gửi email thất bại tới {}: {}", toEmail.trim(), ex.getMessage(), ex);
        }
    }

    private String wrapTemplate(String heading, String bodyHtml) {
        return """
                <!DOCTYPE html>
                <html lang="vi">
                <head>
                    <meta charset="UTF-8" />
                    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
                    <title>%s</title>
                </head>
                <body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: Arial, Helvetica, sans-serif; color: #1e293b;">
                    <table role="presentation" width="100%%" cellspacing="0" cellpadding="0" style="padding: 24px 12px;">
                        <tr>
                            <td align="center">
                                <table role="presentation" width="100%%" cellspacing="0" cellpadding="0" style="max-width: 580px; background-color: #ffffff; border-radius: 10px; overflow: hidden; border: 1px solid #e2e8f0;">
                                    <tr>
                                        <td style="background-color: #1d4ed8; padding: 20px 28px; color: #ffffff;">
                                            <div style="font-size: 20px; font-weight: 700; letter-spacing: 0.3px;">VaultDrive</div>
                                            <div style="font-size: 13px; opacity: 0.9; margin-top: 4px;">%s</div>
                                        </td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 28px; font-size: 15px; line-height: 1.6;">
                                            %s
                                        </td>
                                    </tr>
                                    <tr>
                                        <td style="background-color: #f8fafc; padding: 16px 28px; border-top: 1px solid #e2e8f0; font-size: 12px; color: #64748b; text-align: center;">
                                            &copy; VaultDrive &mdash; Hệ thống lưu trữ và chia sẻ tệp tin an toàn.
                                        </td>
                                    </tr>
                                </table>
                            </td>
                        </tr>
                    </table>
                </body>
                </html>
                """.formatted(heading, heading, bodyHtml);
    }

    private String escapeHtml(String value) {
        if (value == null) {
            return "";
        }
        return HtmlUtils.htmlEscape(value, StandardCharsets.UTF_8.name());
    }

    private String sanitizeHeader(String value) {
        if (value == null) {
            return "";
        }
        return value.replace('\r', ' ').replace('\n', ' ').trim();
    }

    private String sanitizePlainText(String value) {
        if (value == null) {
            return "";
        }
        return value.replace("\r", "");
    }

    private boolean containsCrlf(String value) {
        return value.indexOf('\r') >= 0 || value.indexOf('\n') >= 0;
    }

    private boolean isSafeHttpUrl(String value) {
        if (value == null || value.isBlank()) {
            return false;
        }
        String lower = value.toLowerCase();
        return lower.startsWith("https://") || lower.startsWith("http://");
    }
}
