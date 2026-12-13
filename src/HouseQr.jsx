import { useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";

export const BASE_URL = "https://taarabtadel.github.io/ban-do-thon-co-my-build";

export function mapHash(map, { lat, lng } = map.getCenter()) {
  return `#${map.getZoom().toFixed(2)}/${lat.toFixed(6)}/${lng.toFixed(6)}/${map.getBearing().toFixed(0)}/${map.getPitch().toFixed(0)}`;
}

export default function HouseQr({ house, mapRef }) {
  const dialog = useRef(null);
  const [url, setUrl] = useState("");

  function openQr() {
    const base = BASE_URL.replace(/\/+$/, "");
    setUrl(`${base}/${mapHash(mapRef.current, house)}`);
    dialog.current.showModal();
  }

  return (
    <>
      <button className="qr-link" type="button" aria-haspopup="dialog" onClick={openQr}>
        Xem mã QR
      </button>
      <dialog className="house-qr" ref={dialog} aria-labelledby="house-qr-title">
        <h2 id="house-qr-title">{house.name}</h2>
        <p>Quét mã để mở địa điểm này trên bản đồ</p>
        {url && (
          <>
            <QRCodeSVG value={url} size={260} marginSize={4} level="M" title={house.name} />
            <a href={url} target="_blank" rel="noreferrer">{url}</a>
          </>
        )}
        <form method="dialog"><button type="submit">Đóng</button></form>
      </dialog>
    </>
  );
}
