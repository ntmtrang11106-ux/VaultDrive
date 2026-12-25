// Cấu hình đường dẫn gốc đến Backend API của phần đăng nhập/đăng ký
const API_BASE_URL = "/api/auth";

// Hàm bật/tắt hiển thị mật khẩu (Icon con mắt)
function togglePasswordVisibility(inputId, iconEl) {
  const input = document.getElementById(inputId);
  if (!input) return;
  if (input.type === "password") {
    input.type = "text";
    if (iconEl) {
      iconEl.classList.remove("ph-eye");
      iconEl.classList.add("ph-eye-slash");
    }
  } else {
    input.type = "password";
    if (iconEl) {
      iconEl.classList.remove("ph-eye-slash");
      iconEl.classList.add("ph-eye");
    }
  }
}

// Sự kiện DOMContentLoaded đảm bảo toàn bộ HTML đã được tải xong mới chạy Javascript
document.addEventListener("DOMContentLoaded", () => {
  // ==========================================
  // 1. XỬ LÝ CHỨC NĂNG ĐĂNG NHẬP (LOGIN)
  // ==========================================
  const loginForm = document.getElementById("loginForm");
  if (loginForm) {
    loginForm.addEventListener("submit", async (e) => {
      e.preventDefault();

      const email = document.getElementById("email").value.trim();
      const password = document.getElementById("password").value;
      const errorEl = document.getElementById("errorMessage");
      const btn = document.getElementById("loginBtn");

      // Xóa tất cả các thông báo lỗi cũ trên form
      clearErrors(loginForm);
      setLoading(btn, true);

      let hasError = false;
      if (!email) {
        showFieldError("email", "Vui lòng nhập địa chỉ email!");
        hasError = true;
      }
      if (!password) {
        showFieldError("password", "Vui lòng nhập mật khẩu!");
        hasError = true;
      }
      if (hasError) {
        setLoading(btn, false);
        return;
      }

      try {
        // Gửi HTTP POST request đến Backend API để đăng nhập
        const response = await fetch(`${API_BASE_URL}/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: email, password: password }),
        });

        // Nếu API trả về mã lỗi (sai mật khẩu, chưa xác thực email, 429...), hiển thị đúng message từ backend
        if (!response.ok) {
          const message = await extractErrorMessage(
            response,
            "Email hoặc mật khẩu không đúng. Vui lòng thử lại.",
          );
          throw new Error(message);
        }

        const data = await response.json();

        // Lưu token và role thực tế từ backend trả về
        localStorage.setItem("jwt_token", data.accessToken);
        localStorage.setItem("user_role", data.role);
        if (data.email) {
          localStorage.setItem("user_email", data.email);
        }

        // Kiểm tra quyền (role) để chuyển hướng
        if (data.role === "ROLE_ADMIN") {
          // Chuyển vào khung dashboard.html và mở thẳng tab SOC
          // window.location.href = "dashboard.html";
          window.location.href = "dashboard.html?tab=soc";
        } else {
          // Trang dành cho user
          window.location.href = "dashboard.html";
        }
      } catch (err) {
        // Nếu có lỗi xảy ra (do try/catch hoặc mất mạng), hiển thị thông báo lỗi màu đỏ
        errorEl.textContent = err.message || "Sai thông tin đăng nhập";
        errorEl.style.display = "block";
      } finally {
        // Tắt hiệu ứng loading dù thành công hay thất bại
        setLoading(btn, false);
      }
    });
  }

  // ==========================================
  // 2. XỬ LÝ CHỨC NĂNG ĐĂNG KÝ (REGISTER)
  // ==========================================
  const registerForm = document.getElementById("registerForm");
  if (registerForm) {
    registerForm.addEventListener("submit", async (e) => {
      e.preventDefault();

      const fullname = document.getElementById("fullname").value.trim();
      const email = document.getElementById("email").value.trim();
      const phone = document.getElementById("phone").value.trim();
      const dob = document.getElementById("dob").value;
      const gender = document.getElementById("gender").value;
      const password = document.getElementById("password").value;
      const confirmPassword = document.getElementById("confirmPassword").value;
      const errorEl = document.getElementById("errorMessage");
      const successEl = document.getElementById("successMessage");
      const btn = document.getElementById("registerBtn");

      // Xóa tất cả các lỗi cũ hiển thị trên form
      clearErrors(registerForm);
      successEl.style.display = "none";

      let hasError = false;

      // (A) Kiểm tra rỗng từng trường và báo lỗi ngay dưới ô nhập
      if (!fullname) {
        showFieldError("fullname", "Vui lòng nhập họ và tên!");
        hasError = true;
      }
      if (!email) {
        showFieldError("email", "Vui lòng nhập địa chỉ email!");
        hasError = true;
      }
      if (!phone) {
        showFieldError("phone", "Vui lòng nhập số điện thoại!");
        hasError = true;
      }
      if (!dob) {
        showFieldError("dob", "Vui lòng chọn ngày sinh!");
        hasError = true;
      }
      if (!gender) {
        showFieldError("gender", "Vui lòng chọn giới tính!");
        hasError = true;
      }
      if (!password) {
        showFieldError("password", "Vui lòng tạo mật khẩu!");
        hasError = true;
      }
      if (!confirmPassword) {
        showFieldError("confirmPassword", "Vui lòng xác nhận mật khẩu!");
        hasError = true;
      }

      // Nếu có ô nào trống thì dừng lại
      if (hasError) return;

      // (B) Kiểm tra định dạng số điện thoại (đúng 10 chữ số, không chứa ký tự khác)
      const phoneRegex = /^\d{10}$/;
      if (!phoneRegex.test(phone)) {
        showFieldError(
          "phone",
          "Số điện thoại không hợp lệ (phải đúng 10 chữ số).",
        );
        hasError = true;
      }

      // (C) Kiểm tra tính hợp lệ của mật khẩu bằng Biểu thức chính quy (Regex)
      const pwdRegex = /^[A-Z](?=.*\d)(?=.*[@$!%*?&#^~_.\-+])[A-Za-z\d@$!%*?&#^~_.\-+]{7,}$/;
      if (!pwdRegex.test(password)) {
        showFieldError(
          "password",
          "Mật khẩu phải từ 8 ký tự, bắt đầu bằng chữ hoa, có số và ký tự đặc biệt.",
        );
        hasError = true;
      }

      // (D) Kiểm tra xác nhận mật khẩu có khớp không
      if (password !== confirmPassword) {
        showFieldError("confirmPassword", "Mật khẩu xác nhận không khớp!");
        hasError = true;
      }

      // Nếu có lỗi định dạng thì dừng lại
      if (hasError) return;

      // Bật trạng thái đang xử lý (loading)
      setLoading(btn, true);

      try {
        // Gọi API để gửi thông tin đăng ký lên Server
        const response = await fetch(`${API_BASE_URL}/register`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: email,
            fullName: fullname,
            phone: phone,
            dob: dob,
            gender: gender,
            password: password,
          }),
        });

        if (!response.ok) {
          const message = await extractErrorMessage(
            response,
            "Đăng ký thất bại. Email có thể đã được sử dụng.",
          );
          throw new Error(message);
        }

        const data = await response.json().catch(() => ({}));
        const backendMessage =
          data.message || "Đăng ký tài khoản thành công!";

        // Nhắc người dùng kiểm tra Gmail (bao gồm Spam) để xác thực trước khi đăng nhập
        successEl.textContent = `${backendMessage} Vui lòng kiểm tra hộp thư Gmail (kể cả mục Spam/Thư rác) và bấm vào liên kết xác thực trước khi đăng nhập.`;
        successEl.style.display = "block";
        registerForm.reset();
      } catch (err) {
        errorEl.textContent = err.message;
        errorEl.style.display = "block";
      } finally {
        setLoading(btn, false);
      }
    });
  }

  // ==========================================
  // 3. XỬ LÝ QUÊN MẬT KHẨU (FORGOT PASSWORD)
  // ==========================================
  const forgotForm = document.getElementById("forgotPasswordForm");
  if (forgotForm) {
    forgotForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const email = document.getElementById("email").value.trim();
      const errorEl = document.getElementById("errorMessage");
      const successEl = document.getElementById("successMessage");
      const btn = document.getElementById("forgotBtn");

      clearErrors(forgotForm);
      successEl.style.display = "none";

      if (!email) {
        showFieldError("email", "Vui lòng nhập địa chỉ email!");
        return;
      }
      if (!isValidEmail(email)) {
        showFieldError("email", "Định dạng email không hợp lệ!");
        return;
      }

      setLoading(btn, true);
      try {
        const response = await fetch(`${API_BASE_URL}/forgot-password`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: email }),
        });

        if (!response.ok) {
          const message = await extractErrorMessage(
            response,
            "Không thể gửi yêu cầu khôi phục mật khẩu. Vui lòng thử lại.",
          );
          throw new Error(message);
        }

        const data = await response.json().catch(() => ({}));
        successEl.textContent =
          data.message ||
          "Nếu email tồn tại trong hệ thống, liên kết đặt lại mật khẩu đã được gửi.";
        successEl.style.display = "block";
      } catch (err) {
        errorEl.textContent = err.message || "Có lỗi xảy ra, vui lòng thử lại.";
        errorEl.style.display = "block";
      } finally {
        setLoading(btn, false);
      }
    });
  }

  // ==========================================
  // 4. XỬ LÝ ĐẶT LẠI MẬT KHẨU (RESET PASSWORD)
  // ==========================================
  const resetForm = document.getElementById("resetPasswordForm");
  if (resetForm) {
    const urlParams = new URLSearchParams(window.location.search);
    const resetToken = (urlParams.get("token") || "").trim();
    const errorElInit = document.getElementById("errorMessage");
    const resetBtnInit = document.getElementById("resetBtn");

    if (!resetToken) {
      if (errorElInit) {
        errorElInit.textContent =
          "Liên kết đặt lại mật khẩu không hợp lệ hoặc thiếu token. Vui lòng yêu cầu gửi lại email.";
        errorElInit.style.display = "block";
      }
      if (resetBtnInit) {
        resetBtnInit.disabled = true;
      }
    }

    resetForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const password = document.getElementById("password").value;
      const confirmPassword = document.getElementById("confirmPassword").value;
      const errorEl = document.getElementById("errorMessage");
      const successEl = document.getElementById("successMessage");
      const btn = document.getElementById("resetBtn");

      clearErrors(resetForm);
      successEl.style.display = "none";

      if (!resetToken) {
        errorEl.textContent =
          "Liên kết đặt lại mật khẩu không hợp lệ hoặc thiếu token. Vui lòng yêu cầu gửi lại email.";
        errorEl.style.display = "block";
        return;
      }

      let hasError = false;
      if (!password) {
        showFieldError("password", "Vui lòng nhập mật khẩu mới!");
        hasError = true;
      }
      if (!confirmPassword) {
        showFieldError("confirmPassword", "Vui lòng xác nhận mật khẩu mới!");
        hasError = true;
      }
      if (hasError) return;

      const pwdRegex = /^[A-Z](?=.*\d)(?=.*[@$!%*?&#^~_.\-+])[A-Za-z\d@$!%*?&#^~_.\-+]{7,}$/;
      if (!pwdRegex.test(password)) {
        showFieldError(
          "password",
          "Mật khẩu phải từ 8 ký tự, bắt đầu bằng chữ hoa, có số và ký tự đặc biệt.",
        );
        hasError = true;
      }
      if (password !== confirmPassword) {
        showFieldError("confirmPassword", "Mật khẩu xác nhận không khớp!");
        hasError = true;
      }
      if (hasError) return;

      setLoading(btn, true);
      let resetSucceeded = false;
      try {
        const response = await fetch(`${API_BASE_URL}/reset-password`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            token: resetToken,
            newPassword: password,
            confirmPassword: confirmPassword,
          }),
        });

        if (!response.ok) {
          const message = await extractErrorMessage(
            response,
            "Đặt lại mật khẩu thất bại. Liên kết có thể đã hết hạn hoặc đã được sử dụng.",
          );
          throw new Error(message);
        }

        const data = await response.json().catch(() => ({}));
        resetSucceeded = true;
        successEl.textContent =
          (data.message || "Đặt lại mật khẩu thành công!") +
          " Đang chuyển về trang Đăng nhập...";
        successEl.style.display = "block";
        resetForm.reset();

        setTimeout(() => {
          window.location.href = "login.html";
        }, 2500);
      } catch (err) {
        errorEl.textContent = err.message || "Có lỗi xảy ra, vui lòng thử lại.";
        errorEl.style.display = "block";
      } finally {
        setLoading(btn, false);
        if (resetSucceeded && btn) {
          btn.disabled = true;
        }
      }
    });
  }

  // ==========================================
  // 5. XỬ LÝ XÁC THỰC EMAIL (VERIFY EMAIL)
  // ==========================================
  const verifyContainer = document.getElementById("verifyEmailContainer");
  if (verifyContainer) {
    const loadingState = document.getElementById("verifyLoading");
    const successState = document.getElementById("verifySuccess");
    const errorState = document.getElementById("verifyError");
    const successText = document.getElementById("verifySuccessText");
    const errorText = document.getElementById("verifyErrorText");

    const showVerifyState = (state, message) => {
      if (loadingState) loadingState.style.display = "none";
      if (successState) successState.style.display = "none";
      if (errorState) errorState.style.display = "none";

      if (state === "success") {
        if (successText && message) successText.textContent = message;
        if (successState) successState.style.display = "flex";
      } else {
        if (errorText && message) errorText.textContent = message;
        if (errorState) errorState.style.display = "flex";
      }
    };

    const token = (new URLSearchParams(window.location.search).get("token") || "").trim();
    if (!token) {
      showVerifyState(
        "error",
        "Liên kết xác thực không hợp lệ hoặc thiếu token. Vui lòng kiểm tra lại email.",
      );
    } else {
      (async () => {
        try {
          const response = await fetch(
            `${API_BASE_URL}/verify-email?token=${encodeURIComponent(token)}`,
            { method: "GET" },
          );

          if (!response.ok) {
            const message = await extractErrorMessage(
              response,
              "Liên kết xác thực không hợp lệ, đã hết hạn hoặc đã được sử dụng.",
            );
            throw new Error(message);
          }

          const data = await response.json().catch(() => ({}));
          showVerifyState(
            "success",
            data.message ||
              "Xác thực email thành công! Bạn có thể đăng nhập ngay bây giờ.",
          );
        } catch (err) {
          showVerifyState(
            "error",
            err.message ||
              "Liên kết xác thực không hợp lệ, đã hết hạn hoặc đã được sử dụng.",
          );
        }
      })();
    }
  }

  // ==========================================
  // 6. HÀM HỖ TRỢ (UTILITIES)
  // ==========================================
  function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  }

  async function extractErrorMessage(response, fallbackMessage) {
    try {
      const rawText = await response.text();
      if (!rawText) return fallbackMessage;
      try {
        const parsed = JSON.parse(rawText);
        if (parsed && typeof parsed.message === "string" && parsed.message.trim()) {
          return parsed.message.trim();
        }
        if (parsed && typeof parsed.error === "string" && parsed.error.trim()) {
          return parsed.error.trim();
        }
      } catch {
        // Phản hồi không phải JSON
      }
      if (!rawText.trim().startsWith("<")) {
        return rawText.trim();
      }
      return fallbackMessage;
    } catch {
      return fallbackMessage;
    }
  }
  // Hàm này giúp bật/tắt icon quay vòng tròn trên nút bấm, và vô hiệu hóa nút để tránh người dùng nhấn 2 lần
  function setLoading(btnElement, isLoading) {
    if (isLoading) {
      btnElement.classList.add("loading");
      btnElement.disabled = true;
    } else {
      btnElement.classList.remove("loading");
      btnElement.disabled = false;
    }
  }

  // Hàm xóa tất cả thông báo lỗi (inline và toàn cục)
  function clearErrors(formElement) {
    formElement.querySelectorAll(".field-error").forEach((el) => {
      el.style.display = "none";
      el.textContent = "";
    });
    formElement
      .querySelectorAll(".input-error")
      .forEach((el) => el.classList.remove("input-error"));
    const globalError = formElement.querySelector(".error-message");
    if (globalError) {
      globalError.style.display = "none";
      globalError.textContent = "";
    }
  }

  // Hàm hiển thị lỗi ngay dưới ô nhập liệu
  function showFieldError(inputId, message) {
    const inputElement = document.getElementById(inputId);
    const errorElement = document.getElementById(inputId + "Error");
    if (inputElement) {
      inputElement.classList.add("input-error");
    }
    if (errorElement) {
      errorElement.textContent = message;
      errorElement.style.display = "block";
    }
  }

  // Tự động ẩn lỗi khi người dùng bắt đầu gõ vào ô nhập
  document
    .querySelectorAll(".auth-form input, .auth-form select")
    .forEach((input) => {
      input.addEventListener("input", function () {
        // Xóa class viền đỏ
        this.classList.remove("input-error");

        // Ẩn thông báo chữ đỏ bên dưới
        const errorElement = document.getElementById(this.id + "Error");
        if (errorElement) {
          errorElement.style.display = "none";
          errorElement.textContent = "";
        }

        // Ẩn luôn thông báo lỗi chung nếu có
        const globalError =
          this.closest("form").querySelector(".error-message");
        if (globalError) {
          globalError.style.display = "none";
          globalError.textContent = "";
        }
      });
    });
});
