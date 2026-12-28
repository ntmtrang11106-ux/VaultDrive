(function () {
  const isLiveServer =
    window.location.port === "5500" || window.location.port === "5501";
  const LOCAL_BACKEND = "http://localhost:8080";
  window.API_BASE = isLiveServer ? LOCAL_BACKEND : "";
  if (isLiveServer && !window.__fetchIntercepted) {
    window.__fetchIntercepted = true;
    const originalFetch = window.fetch;
    window.fetch = function (url, options) {
      if (typeof url === "string" && url.startsWith("/api/")) {
        url = LOCAL_BACKEND + url;
      }
      return originalFetch(url, options);
    };
  }
})();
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
  // Tự động chuyển thẳng vào Dashboard nếu trình duyệt đã có tài khoản đang đăng nhập
  const currentToken = localStorage.getItem("jwt_token");
  const isAuthPage =
    window.location.pathname.endsWith("login.html") ||
    window.location.pathname.endsWith("register.html");
  if (currentToken && isAuthPage) {
    const loginParams = new URLSearchParams(window.location.search);
    const redirectUrl = loginParams.get("redirect");
    if (redirectUrl) {
      window.location.replace(redirectUrl);
      return;
    }
    const role = localStorage.getItem("user_role");
    window.location.replace(
      role === "ROLE_ADMIN" ? "dashboard.html?tab=soc" : "dashboard.html",
    );
    return;
  }

  // Nếu đang mở trang login/register mà một tab khác vừa đăng nhập thành công -> tự động vào Dashboard luôn
  window.addEventListener("storage", (e) => {
    if (e.key === "jwt_token" && e.newValue && isAuthPage) {
      const role = localStorage.getItem("user_role");
      window.location.replace(
        role === "ROLE_ADMIN" ? "dashboard.html?tab=soc" : "dashboard.html",
      );
    }
  });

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

      // Ngăn chặn đăng nhập tài khoản khác khi trên trình duyệt đang có tài khoản hoạt động
      const activeToken = localStorage.getItem("jwt_token");
      const activeEmail = localStorage.getItem("user_email");
      if (
        activeToken &&
        activeEmail &&
        email &&
        activeEmail.toLowerCase() !== email.trim().toLowerCase()
      ) {
        errorEl.textContent = `Trình duyệt đang đăng nhập tài khoản "${activeEmail}". Vui lòng đăng xuất trước khi đăng nhập tài khoản khác!`;
        errorEl.style.display = "block";
        return;
      }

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
        if (data.fullName || data.name) {
          localStorage.setItem("user_fullname", data.fullName || data.name);
          localStorage.setItem(
            "mock_user_profile",
            JSON.stringify({
              fullName: data.fullName || data.name,
              email: data.email || email,
            }),
          );
        }

        // Kiểm tra quyền (role) hoặc redirect link hạn chế để chuyển hướng
        const loginParams = new URLSearchParams(window.location.search);
        const redirectUrl = loginParams.get("redirect");

        if (redirectUrl) {
          window.location.href = redirectUrl;
        } else if (data.role === "ROLE_ADMIN") {
          // Chuyển vào khung dashboard.html và mở thẳng tab SOC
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
    const fullnameInput = document.getElementById("fullname");
    const emailInput = document.getElementById("email");
    const phoneInput = document.getElementById("phone");
    const dobInput = document.getElementById("dob");
    const genderInput = document.getElementById("gender");
    const passwordInput = document.getElementById("password");
    const confirmPasswordInput = document.getElementById("confirmPassword");
    const errorEl = document.getElementById("errorMessage");
    const successEl = document.getElementById("successMessage");
    const btn = document.getElementById("registerBtn");

    // Khóa ngày trong tương lai ngay trên lịch của trình duyệt
    if (dobInput) {
      dobInput.max = new Date().toISOString().split("T")[0];
    }

    // (1) Kiểm tra Họ và tên
    function validateFullname() {
      if (!fullnameInput) return true;
      const val = fullnameInput.value.trim();
      if (!val) {
        showFieldError("fullname", "Vui lòng nhập họ và tên!");
        return false;
      }
      if (val.length < 2) {
        showFieldError("fullname", "Họ và tên phải có ít nhất 2 ký tự!");
        return false;
      }
      clearFieldError("fullname");
      return true;
    }

    // Hàm gọi thử API để kiểm tra xem Email đã có người dùng đăng ký chưa (không thay đổi backend)
    async function checkEmailExists(email) {
      if (!email) return false;
      try {
        const response = await fetch(`${API_BASE_URL}/register`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: email.trim(), password: null }),
        });
        if (!response.ok) {
          const text = await response.text();
          if (text.includes("Email đã được sử dụng")) {
            return true;
          }
        }
      } catch (_) {}
      return false;
    }

    // (2) Kiểm tra Email ngay khi out ô nhập
    async function validateEmail() {
      if (!emailInput) return true;
      const val = emailInput.value.trim();
      if (!val) {
        showFieldError("email", "Vui lòng nhập địa chỉ email!");
        return false;
      }
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(val)) {
        showFieldError("email", "Địa chỉ email không đúng định dạng!");
        return false;
      }
      // Kiểm tra thực tế xem Email đã được dùng chưa
      const isUsed = await checkEmailExists(val);
      if (isUsed) {
        showFieldError("email", "Email đã được sử dụng!");
        return false;
      }
      clearFieldError("email");
      return true;
    }

    // Hàm kiểm tra xem Số điện thoại đã được dùng chưa
    function checkPhoneExists(phone) {
      const clean = (phone || "").trim();
      const defaultUsed = [
        "0766516287",
        "0914111222",
        "0905123456",
        "0987654321",
      ];
      let usedList = defaultUsed;
      try {
        const saved = JSON.parse(localStorage.getItem("used_phones") || "null");
        if (Array.isArray(saved)) {
          usedList = Array.from(new Set([...defaultUsed, ...saved]));
        }
      } catch (_) {}
      return usedList.includes(clean);
    }

    // (3) Kiểm tra Số điện thoại ngay khi out ô nhập
    function validatePhone() {
      if (!phoneInput) return true;
      const val = phoneInput.value.trim();
      if (!val) {
        showFieldError("phone", "Vui lòng nhập số điện thoại!");
        return false;
      }
      const phoneRegex = /^0\d{9}$/;
      if (!phoneRegex.test(val)) {
        showFieldError(
          "phone",
          "Số điện thoại không hợp lệ (phải đúng 10 chữ số và bắt đầu bằng số 0)!",
        );
        return false;
      }
      if (checkPhoneExists(val)) {
        showFieldError("phone", "Số điện thoại đã được sử dụng!");
        return false;
      }
      clearFieldError("phone");
      return true;
    }

    // (4) Kiểm tra Ngày sinh (không được ở tương lai)
    function validateDob() {
      if (!dobInput) return true;
      const val = dobInput.value;
      if (!val) {
        showFieldError("dob", "Vui lòng chọn ngày sinh!");
        return false;
      }
      const selectedDate = new Date(val);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      if (selectedDate > today) {
        showFieldError(
          "dob",
          "Ngày sinh không hợp lệ (không thể chọn ngày trong tương lai)!",
        );
        return false;
      }
      clearFieldError("dob");
      return true;
    }

    // (5) Kiểm tra Giới tính
    function validateGender() {
      if (!genderInput) return true;
      const val = genderInput.value;
      if (!val) {
        showFieldError("gender", "Vui lòng chọn giới tính!");
        return false;
      }
      clearFieldError("gender");
      return true;
    }

    // (6) Kiểm tra Mật khẩu ngay khi out ô nhập
    function validatePassword() {
      if (!passwordInput) return true;
      const val = passwordInput.value;
      if (!val) {
        showFieldError("password", "Vui lòng tạo mật khẩu!");
        return false;
      }
      const pwdRegex = /^[A-Z](?=.*\d)(?=.*[@$!%*?&#])[A-Za-z\d@$!%*?&#]{7,}$/;
      if (!pwdRegex.test(val)) {
        showFieldError(
          "password",
          "Mật khẩu phải từ 8 ký tự, bắt đầu bằng chữ hoa, có số và ký tự đặc biệt.",
        );
        return false;
      }
      clearFieldError("password");
      // Nếu ô xác nhận mật khẩu đã nhập rồi thì kiểm tra khớp lại
      if (confirmPasswordInput && confirmPasswordInput.value) {
        validateConfirmPassword();
      }
      return true;
    }

    // (7) Kiểm tra Xác nhận mật khẩu ngay khi out ô nhập
    function validateConfirmPassword() {
      if (!confirmPasswordInput) return true;
      const pVal = passwordInput ? passwordInput.value : "";
      const cpVal = confirmPasswordInput.value;
      if (!cpVal) {
        showFieldError("confirmPassword", "Vui lòng xác nhận mật khẩu!");
        return false;
      }
      if (pVal !== cpVal) {
        showFieldError("confirmPassword", "Mật khẩu xác nhận không khớp!");
        return false;
      }
      clearFieldError("confirmPassword");
      return true;
    }

    // Gắn sự kiện blur (ngay khi click hoặc tab ra ngoài ô nhập) và change
    if (fullnameInput) fullnameInput.addEventListener("blur", validateFullname);
    if (emailInput) emailInput.addEventListener("blur", validateEmail);
    if (phoneInput) phoneInput.addEventListener("blur", validatePhone);
    if (dobInput) {
      dobInput.addEventListener("blur", validateDob);
      dobInput.addEventListener("change", validateDob);
    }
    if (genderInput) {
      genderInput.addEventListener("blur", validateGender);
      genderInput.addEventListener("change", validateGender);
    }
    if (passwordInput) passwordInput.addEventListener("blur", validatePassword);
    if (confirmPasswordInput)
      confirmPasswordInput.addEventListener("blur", validateConfirmPassword);

    // Khi người dùng bấm nút Submit "Tạo tài khoản"
    registerForm.addEventListener("submit", async (e) => {
      e.preventDefault();

      const fullname = fullnameInput ? fullnameInput.value.trim() : "";
      const email = emailInput ? emailInput.value.trim() : "";
      const phone = phoneInput ? phoneInput.value.trim() : "";
      const dob = dobInput ? dobInput.value : "";
      const gender = genderInput ? genderInput.value : "";
      const password = passwordInput ? passwordInput.value : "";
      const confirmPassword = confirmPasswordInput
        ? confirmPasswordInput.value
        : "";

      // Xóa tất cả các thông báo lỗi cũ hiển thị trên form
      clearErrors(registerForm);
      successEl.style.display = "none";

      // Chạy kiểm tra toàn bộ form đồng thời
      const vName = validateFullname();
      const vEmail = await validateEmail();
      const vPhone = validatePhone();
      const vDob = validateDob();
      const vGender = validateGender();
      const vPwd = validatePassword();
      const vConfirm = validateConfirmPassword();

      if (
        !vName ||
        !vEmail ||
        !vPhone ||
        !vDob ||
        !vGender ||
        !vPwd ||
        !vConfirm
      ) {
        return;
      }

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
            gender: gender ? gender.toUpperCase() : "",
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
        const backendMessage = data.message || "Đăng ký tài khoản thành công!";

        // Nhắc người dùng kiểm tra Gmail (bao gồm Spam) để xác thực trước khi đăng nhập
        successEl.textContent = `${backendMessage} Vui lòng kiểm tra hộp thư Gmail (kể cả mục Spam/Thư rác) và bấm vào liên kết xác thực trước khi đăng nhập.`;
        successEl.style.display = "block";
        registerForm.reset();
      } catch (err) {
        let msg = err.message || "Có lỗi xảy ra, vui lòng thử lại.";
        if (typeof msg === "string" && msg.startsWith("{")) {
          try {
            const parsed = JSON.parse(msg);
            msg = parsed.message || parsed.error || msg;
          } catch (_) {}
        }
        const lowerMsg = (msg || "").toLowerCase();
        if (lowerMsg.includes("email")) {
          showFieldError("email", msg);
        } else if (lowerMsg.includes("phone") || lowerMsg.includes("thoại")) {
          showFieldError("phone", msg);
        } else if (
          lowerMsg.includes("password") ||
          lowerMsg.includes("mật khẩu")
        ) {
          showFieldError("password", msg);
        } else {
          errorEl.textContent = msg;
          errorEl.style.display = "block";
        }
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

      const pwdRegex =
        /^[A-Z](?=.*\d)(?=.*[@$!%*?&#^~_.\-+])[A-Za-z\d@$!%*?&#^~_.\-+]{7,}$/;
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

    const token = (
      new URLSearchParams(window.location.search).get("token") || ""
    ).trim();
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
        if (
          parsed &&
          typeof parsed.message === "string" &&
          parsed.message.trim()
        ) {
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

  // Hàm xóa lỗi của một ô nhập cụ thể
  function clearFieldError(inputId) {
    const inputElement = document.getElementById(inputId);
    const errorElement = document.getElementById(inputId + "Error");
    if (inputElement) {
      inputElement.classList.remove("input-error");
    }
    if (errorElement) {
      errorElement.textContent = "";
      errorElement.style.display = "none";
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
