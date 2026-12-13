export const permissionMessage =
  "Hãy bật Dịch vụ vị trí trên điện thoại và cho phép trình duyệt cùng trang này truy cập vị trí. Nếu đang mở trong ứng dụng, hãy thử mở bằng Safari hoặc Chrome.";

export function requestPosition(geo, success, fail, isActive) {
  function attempt(precise) {
    function onError(error) {
      if (!isActive()) return;
      if (error.code === 1 || error.name === "SecurityError") {
        fail(permissionMessage);
      } else if (precise) {
        attempt(false);
      } else {
        fail(error.code === 3
          ? "Đã hết thời gian tìm vị trí. Hãy đến nơi thoáng hơn và thử lại."
          : "Thiết bị chưa xác định được vị trí. Hãy kiểm tra Dịch vụ vị trí và kết nối mạng rồi thử lại.");
      }
    }

    try {
      geo.getCurrentPosition(position => {
        if (isActive()) success(position);
      }, onError, {
        enableHighAccuracy: precise,
        maximumAge: precise ? 0 : 30000,
        timeout: precise ? 15000 : 20000,
      });
    } catch (error) {
      onError(error);
    }
  }
  attempt(true);
}
