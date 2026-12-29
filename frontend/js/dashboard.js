// Mục đích: File JS CỐT LÕI của toàn bộ dashboard.
//   - Định nghĩa API_BASE_URL và fetchWithAuth (dùng chung cho MỌI file JS)
//   - Kiểm tra đăng nhập (Route Protection)
//   - Khởi tạo giao diện (initDashboardUI)
//   - Xử lý điều hướng tab, chuyển view Grid/List
//   - Lấy thông tin bộ nhớ, thông tin user từ backend/localStorage

// ================================================================
// CẤU HÌNH API
// ================================================================

// Đường dẫn gốc của Backend API.
// Mọi endpoint đều nối thêm vào: API_BASE_URL + "/files", "/folders", v.v.
const API_BASE_URL = "/api";

// ================================================================
// XÁC THỰC (AUTHENTICATION)
// ================================================================

/**
 * checkAuth() - Kiểm tra xem người dùng đã đăng nhập chưa
 * Cách hoạt động:
 *   - Đọc JWT token từ localStorage (được lưu lúc đăng nhập thành công)
 *   - Nếu KHÔNG có token → chuyển hướng ngay về trang đăng nhập
 *   - Nếu CÓ token → trả về token để dùng trong các API call
 */
function checkAuth() {
  const token = localStorage.getItem("jwt_token"); // Đọc token đã lưu
  if (!token) {
    const urlParams = new URLSearchParams(window.location.search);
    const hasPublicToken = !!(
      urlParams.get("token") || urlParams.get("shareToken")
    );

    // Chỉ link công khai có token chia sẻ mới cho phép xem tự do mà không cần đăng nhập
    if (hasPublicToken) {
      return null;
    }

    // Các link nội bộ / link hạn chế (fileId, folderId) bắt buộc phải đăng nhập trước!
    const returnUrl = window.location.pathname + window.location.search;
    window.location.href = `login.html?redirect=${encodeURIComponent(returnUrl)}`;
    return null;
  }
  return token; // Token hợp lệ → trả về để dùng tiếp
}

// Gọi ngay khi file được tải → bảo vệ trang dashboard
checkAuth();

// ================================================================
// HỆ THỐNG THÔNG BÁO TOAST & CẢNH BÁO AN NINH (TOAST NOTIFICATIONS)
// ================================================================

function showToast(message, type = "info", title = "") {
  let container = document.getElementById("vaultdrive-toast-container");
  if (!container) {
    container = document.createElement("div");
    container.id = "vaultdrive-toast-container";
    document.body.appendChild(container);
  }

  const toast = document.createElement("div");
  toast.className = `vaultdrive-toast toast-${type}`;

  let iconClass = "ph-fill ph-info";
  let defaultTitle = "Thông báo";
  if (type === "success") {
    iconClass = "ph-fill ph-check-circle";
    defaultTitle = "Thành công";
  } else if (type === "error" || type === "danger") {
    iconClass = "ph-fill ph-x-circle";
    defaultTitle = "Lỗi";
  } else if (type === "warning") {
    iconClass = "ph-fill ph-shield-warning";
    defaultTitle = "Cảnh báo bảo mật";
  }

  const displayTitle = title || defaultTitle;
  const duration =
    type === "warning" || type === "error" || type === "danger" ? 5000 : 4500;

  toast.innerHTML = `
    <div class="vaultdrive-toast-icon-wrap">
      <i class="${iconClass}"></i>
    </div>
    <div class="vaultdrive-toast-content">
      <div class="vaultdrive-toast-title">
        <span>${displayTitle}</span>
      </div>
      <div class="vaultdrive-toast-message">${message}</div>
    </div>
    <button class="vaultdrive-toast-close" type="button" aria-label="Đóng">
      <i class="ph-bold ph-x"></i>
    </button>
    <div class="vaultdrive-toast-progress">
      <div class="vaultdrive-toast-progress-bar" style="animation-duration: ${duration}ms;"></div>
    </div>
  `;

  const closeBtn = toast.querySelector(".vaultdrive-toast-close");
  let autoDismissTimer = null;

  const dismiss = () => {
    if (autoDismissTimer) clearTimeout(autoDismissTimer);
    toast.style.opacity = "0";
    toast.style.transform = "translateX(115%)";
    setTimeout(() => {
      if (toast.parentNode) toast.parentNode.removeChild(toast);
    }, 320);
  };

  closeBtn.addEventListener("click", dismiss);
  container.appendChild(toast);

  // Tự động đếm lùi và trượt ẩn
  autoDismissTimer = setTimeout(dismiss, duration);
}
window.showToast = showToast;

// ================================================================
// HÀM GỌI API CÓ XÁC THỰC (fetchWithAuth)
// ================================================================

/**
 * fetchWithAuth(endpoint, options) - Wrapper của fetch() tự động thêm JWT token vào header
 * @param {string} endpoint - Đường dẫn API, VD: "/files", "/folders/1/trash"
 * @param {object} options  - Options của fetch() (method, body, headers...)
 * @returns {Response}       - Kết quả fetch() để caller tự xử lý .json() hay .blob()
 *
 * Lý do cần wrapper này: Mọi API đều cần header "Authorization: Bearer <token>".
 * Thay vì viết đi viết lại ở mỗi chỗ, ta viết 1 lần ở đây.
 */
async function fetchWithAuth(endpoint, options = {}) {
  const token = checkAuth(); // Lấy token (đồng thời check auth)
  if (!token) return; // Nếu không có token → checkAuth đã redirect, dừng hàm

  // Tạo Headers object để thêm/đọc header một cách linh hoạt
  const headers = options.headers
    ? new Headers(options.headers)
    : new Headers();

  // Tránh đè Content-Type nếu đang gửi FormData (trình duyệt tự thêm boundary)
  // Nếu gửi JSON → tự thêm Content-Type: application/json
  if (!(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  // Thêm JWT token vào header Authorization (Spring Security đọc header này)
  headers.set("Authorization", `Bearer ${token}`);

  // Ghép options gốc với headers mới (spread operator)
  const config = {
    ...options, // Giữ nguyên method, body, ... từ options gốc
    headers: headers, // Ghi đè headers bằng headers đã bổ sung
  };

  // Thực hiện HTTP request đến Backend
  const response = await fetch(`${API_BASE_URL}${endpoint}`, config);

  // Xử lý lỗi xác thực: 401 Unauthorized (token hết hạn hoặc không hợp lệ)
  if (response.status === 401) {
    localStorage.removeItem("jwt_token"); // Xóa token cũ
    localStorage.removeItem("user_role"); // Xóa role cũ
    localStorage.removeItem("user_email"); // Xóa email cũ
    showToast(
      "Phiên đăng nhập đã hết hạn. Đang chuyển về trang đăng nhập...",
      "error",
      "Hết phiên đăng nhập",
    );
    setTimeout(() => {
      window.location.href = "login.html";
    }, 1200);
    return response;
  }

  // Xử lý lỗi bảo mật / phân quyền / tường lửa WAF: 403 Forbidden hoặc 429 Too Many Requests
  // GIỮ NGUYÊN NGƯỜI DÙNG TẠI TRANG, không xóa token và không chuyển hướng login
  if (response.status === 403 || response.status === 429) {
    // Không hiển thị toast popup góc dưới bên phải cho lỗi 403 (bị từ chối / chưa cấp quyền)
    // để tránh làm phiền người dùng và đã có màn hình / thông báo tương ứng xử lý
    if (response.status === 429) {
      showToast(
        "Bạn đang gửi quá nhiều yêu cầu cùng lúc. Vui lòng thử lại sau!",
        "warning",
        "Cảnh báo bảo mật",
      );
    }
    return response;
  }

  return response; // Trả response cho caller xử lý tiếp
}

// ================================================================
// ĐIỀU HƯỚNG TAB (Tab Navigation)
// ================================================================

/**
 * setupTabNavigation() - Gắn sự kiện click cho các tab nav trong Sidebar
 * Khi click một tab:
 *   1. Bỏ active tab cũ, active tab mới + đổi icon fill/outline
 *   2. Reset folder path về root
 *   3. Cập nhật Breadcrumb
 *   4. Load dữ liệu phù hợp với tab (gọi loadDashboardData)
 */
function setupTabNavigation() {
  // Lấy tất cả các .nav-item trong menu (Tệp của tôi, Được chia sẻ, Thùng rác, Cài đặt)
  const navItems = document.querySelectorAll("#main-nav-menu .nav-item");
  const breadcrumbContainer = document.getElementById("breadcrumb-container");

  navItems.forEach((item) => {
    item.addEventListener("click", async () => {
      // --- Bước 1: Reset trạng thái TẤT CẢ tab về không active ---
      navItems.forEach((nav) => {
        nav.classList.remove("active"); // Bỏ màu xanh

        // Đổi icon từ ph-fill (đặc) → ph (nét mảnh) cho tab không active
        const icon = nav.querySelector("i");
        if (icon && icon.classList.contains("ph-fill")) {
          icon.classList.remove("ph-fill");
          icon.classList.add("ph");
        }
      });

      // --- Bước 2: Active tab vừa được click ---
      item.classList.add("active");

      // Đổi icon từ ph (nét mảnh) → ph-fill (đặc) cho tab active
      const icon = item.querySelector("i");
      if (icon && icon.classList.contains("ph")) {
        icon.classList.remove("ph");
        icon.classList.add("ph-fill");
      }

      // --- Bước 3: Lấy loại view từ data-view attribute ---
      // VD: <li data-view="home"> → viewType = 'home'
      const viewType = item.dataset.view; // 'home' | 'shared' | 'trash' | 'settings'

      // Reset ô tìm kiếm nếu đang search
      const searchInput =
        document.getElementById("searchInput") ||
        document.querySelector(".search-bar input");
      if (searchInput) {
        searchInput.value = "";
        searchInput.blur();
      }
      window.isSearching = false;
      window.lastSearchResults = null;

      // Reset navigation về root (hủy trạng thái đang ở thư mục con)
      window.currentFolderId = null; // Không còn đang ở trong thư mục nào

      // Xác định tiêu đề breadcrumb cho từng tab
      const rootTitle =
        viewType === "shared"
          ? "Được chia sẻ"
          : viewType === "trash"
            ? "Thùng rác"
            : viewType === "settings"
              ? "Cài đặt"
              : viewType === "recent"
                ? "Gần đây"
                : "Tệp của tôi";

      // Reset lịch sử điều hướng thư mục về gốc
      window.folderPathTrail = [{ id: null, name: rootTitle }];

      // Cập nhật tiêu đề tab trình duyệt
      document.title = `${rootTitle} - VaultDrive`;

      // --- Bước 4: Cập nhật Breadcrumb UI ---
      if (typeof updateBreadcrumbUI === "function") {
        updateBreadcrumbUI(); // Nếu hàm này đã được định nghĩa (trong file-actions.js)
      } else if (breadcrumbContainer) {
        // Fallback: gán trực tiếp nếu hàm updateBreadcrumbUI chưa sẵn sàng
        breadcrumbContainer.innerHTML = `<span class="current">${rootTitle}</span>`;
      }

      // --- Bước 5: Tải file HTML giao diện (Lazy loading) nếu cần ---
      if (viewType === "trash") {
        const container = document.getElementById("trash-view-container");
        if (container && container.innerHTML.trim() === "") {
          try {
            const res = await fetch("views/trash-view.html");
            if (res.ok) {
              container.innerHTML = await res.text();
            }
          } catch (e) {
            console.error("Failed to load trash view:", e);
          }
        }
      } else if (viewType === "settings") {
        const container = document.getElementById("settings-view-container");
        if (container && container.innerHTML.trim() === "") {
          try {
            const res = await fetch("views/settings-view.html?v=2.5");
            if (res.ok) {
              container.innerHTML = await res.text();
            }
          } catch (e) {
            console.error("Failed to load settings view:", e);
          }
        }
      }

      // --- Bước 6: Load dữ liệu cho tab tương ứng ---
      loadDashboardData(viewType); // Gọi hàm load data (định nghĩa trong file-actions.js)
    });
  });
}

// ================================================================
// CHUYỂN ĐỔI GIAO DIỆN GRID / LIST (View Toggle)
// ================================================================

/**
 * setupViewToggle() - Gắn sự kiện click cho 2 nút Grid View / List View
 * Grid View: Hiển thị file/folder dạng lưới ô vuông
 * List View:  Hiển thị file/folder dạng bảng với cột tên/ngày/kích thước/chia sẻ
 */
function setupViewToggle() {
  // Tìm nút Grid View (chứa icon ph-squares-four) và lấy phần tử cha (button)
  const gridBtn = document.querySelector(
    ".view-btn i.ph-squares-four",
  )?.parentElement;
  // Tìm nút List View
  const listBtn = document.querySelector(".view-btn i.ph-list")?.parentElement;
  const contentScroll = document.querySelector(".content-scroll");

  if (gridBtn) {
    gridBtn.addEventListener("click", () => {
      gridBtn.classList.add("active"); // Highlight nút Grid
      if (listBtn) listBtn.classList.remove("active"); // Bỏ highlight nút List

      // Xóa class .list-view → CSS sẽ hiển thị dạng lưới
      if (contentScroll) contentScroll.classList.remove("list-view");
      const gridFiles = document.querySelector(".grid-files");
      if (gridFiles) gridFiles.classList.remove("list-view");

      if (
        window.currentViewType === "trash" ||
        window.currentViewType === "settings"
      ) {
        if (gridFiles)
          gridFiles.style.setProperty("display", "none", "important");
        const gridFolders = document.querySelector(".grid-folders");
        if (gridFolders)
          gridFolders.style.setProperty("display", "none", "important");
      }

      // Cập nhật tên tệp tin dạng Grid View (cắt thông minh bảo toàn đuôi file)
      document.querySelectorAll(".file-name").forEach((nameEl) => {
        const fullName = nameEl.dataset.fullName || nameEl.title;
        if (fullName && typeof window.formatMiddleTruncate === "function") {
          nameEl.textContent = window.formatMiddleTruncate(fullName, 26);
        }
      });

      // Nếu đang ở gốc tab "Được chia sẻ" và KHÔNG trong trạng thái tìm kiếm → render lại theo format Grid
      if (
        !window.isSearching &&
        !window.currentFolderId &&
        window.currentViewType === "shared" &&
        typeof renderSharedView === "function"
      ) {
        renderSharedView();
      }
    });
  }

  if (listBtn) {
    listBtn.addEventListener("click", () => {
      listBtn.classList.add("active");
      if (gridBtn) gridBtn.classList.remove("active");

      // Thêm class .list-view → CSS sẽ hiển thị dạng bảng
      if (contentScroll) contentScroll.classList.add("list-view");
      const gridFiles = document.querySelector(".grid-files");
      if (gridFiles) gridFiles.classList.add("list-view");

      if (
        window.currentViewType === "trash" ||
        window.currentViewType === "settings"
      ) {
        if (gridFiles)
          gridFiles.style.setProperty("display", "none", "important");
        const gridFolders = document.querySelector(".grid-folders");
        if (gridFolders)
          gridFolders.style.setProperty("display", "none", "important");
      }

      // Cập nhật tên tệp tin dạng List View (chiều ngang rộng hơn nên cho phép hiển thị dài hơn)
      document.querySelectorAll(".file-name").forEach((nameEl) => {
        const fullName = nameEl.dataset.fullName || nameEl.title;
        if (fullName && typeof window.formatMiddleTruncate === "function") {
          nameEl.textContent = window.formatMiddleTruncate(fullName, 65);
        }
      });

      // Nếu đang ở gốc tab "Được chia sẻ" và KHÔNG trong trạng thái tìm kiếm → render lại theo format List
      if (
        !window.isSearching &&
        !window.currentFolderId &&
        window.currentViewType === "shared" &&
        typeof renderSharedView === "function"
      ) {
        renderSharedView();
      }
    });
  }
}

// ================================================================
// HÀM KHỞI TẠO DASHBOARD (entry point)
// ================================================================

/**
 * window.initDashboardUI - Hàm khởi tạo toàn bộ giao diện dashboard
 * Gán lên window để layout.js có thể gọi sau khi chèn Sidebar & Header vào DOM.
 *
 * Thứ tự khởi tạo:
 *   1. Gắn sự kiện tab nav & view toggle
 *   2. Setup Upload Modal & Drag&Drop
 *   3. Load dữ liệu trang chủ (home)
 *   4. Lấy thông tin bộ nhớ
 *   5. Lấy thông báo
 *   6. Lấy số lượng file được chia sẻ (hiện lên badge)
 *   7. Hiển thị thông tin user
 */
window.initDashboardUI = function () {
  const urlParams = new URLSearchParams(window.location.search);
  const isPreviewOnly =
    !!(
      urlParams.get("token") ||
      urlParams.get("shareToken") ||
      urlParams.get("fileId") ||
      urlParams.get("previewFileId")
    ) || document.documentElement.classList.contains("preview-only-mode");
  if (isPreviewOnly) {
    return;
  }

  setupTabNavigation(); // 1a. Gắn sự kiện cho các tab
  setupViewToggle(); // 1b. Gắn sự kiện cho nút Grid/List

  // 2. Setup Upload Modal (nếu hàm setupUploadModal đã được định nghĩa bởi file-actions.js)
  if (typeof setupUploadModal === "function") setupUploadModal();

  // Setup Drag & Drop vào dropzone (nếu hàm đã sẵn sàng)
  if (typeof setupDragAndDrop === "function") setupDragAndDrop();

  // 3. Load dữ liệu view 'home' (Tệp của tôi) ngay khi vào trang
  if (typeof loadDashboardData === "function") loadDashboardData("home");

  // 4. (Đã chuyển logic storage sang layout.js)

  // 5. Lấy danh sách thông báo từ backend
  if (typeof fetchNotifications === "function") fetchNotifications();

  // 6. Lấy trước số lượng file chia sẻ để gán lên huy hiệu (badge) mà không cần click tab
  if (typeof fetchSharedCountBadge === "function") fetchSharedCountBadge();

  // 7. Đồng bộ thông tin Họ tên và Avatar của người dùng lên Sidebar
  if (typeof window.renderUserInfo === "function") window.renderUserInfo();
};

// ================================================================
// KHỞI CHẠY KHI DOM SẴN SÀNG
// ================================================================

// DOMContentLoaded: Chạy sau khi HTML được parse xong (nhưng TRƯỚC khi ảnh, CSS tải xong)
document.addEventListener("DOMContentLoaded", () => {
  // Chỉ gọi initDashboardUI trực tiếp nếu KHÔNG có layout động
  // (Khi có layout.js, layout.js sẽ tự gọi initDashboardUI sau khi chèn layout xong)
  if (
    !document.getElementById("sidebar-container") &&
    !document.getElementById("header-container")
  ) {
    // Sidebar & Header đã có sẵn trong HTML (không cần tải động) → khởi tạo ngay
    window.initDashboardUI();
  }
  // Nếu CÓ sidebar-container → layout.js đang xử lý, không cần gọi ở đây
});

// ================================================================
// TIỆN ÍCH FORMAT DỮ LIỆU
// ================================================================

/**
 * formatSizeGlobal(bytes) - Chuyển đổi dung lượng từ bytes sang đơn vị đọc được
 * VD: 1536 → "1.5 KB", 5242880 → "5.0 MB"
 * @param {number} bytes - Dung lượng tính bằng byte
 * @returns {string}      - Chuỗi định dạng đọc được
 */
window.formatSizeGlobal = function (bytes) {
  if (!bytes) return "0 B"; // Trả về "0 B" nếu bytes là null/undefined/0

  const k = 1024; // 1 KB = 1024 B
  const sizes = ["B", "KB", "MB", "GB", "TB"]; // Mảng đơn vị

  // Tính bậc (i): log base 1024 của bytes → xác định đơn vị phù hợp
  // VD: 1536 bytes → log(1536)/log(1024) ≈ 1.05 → floor = 1 → "KB"
  const i = Math.floor(Math.log(bytes) / Math.log(k));

  // Chia bytes cho 1024^i và làm tròn 1 chữ số thập phân
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
};
