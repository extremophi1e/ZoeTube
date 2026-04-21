import { ImageResponse } from "next/og";

export const size = {
  width: 512,
  height: 512
};

export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          alignItems: "center",
          background:
            "radial-gradient(circle at 20% 18%, rgba(255,255,255,0.28), transparent 24%), linear-gradient(145deg, #ff8cc8 0%, #ff73b8 42%, #cdb7ff 74%, #97ead6 100%)",
          display: "flex",
          height: "100%",
          justifyContent: "center",
          width: "100%"
        }}
      >
        <svg height="360" viewBox="0 0 360 360" width="360">
          <rect
            fill="rgba(255, 250, 253, 0.94)"
            height="360"
            rx="112"
            stroke="rgba(255,255,255,0.52)"
            strokeWidth="14"
            width="360"
          />
          <rect fill="url(#panelGradient)" height="210" rx="88" width="238" x="61" y="75" />
          <polygon fill="white" points="164,136 164,224 236,180" />
          <circle cx="276" cy="88" fill="#97ead6" r="33" stroke="rgba(255,255,255,0.9)" strokeWidth="10" />
          <defs>
            <linearGradient id="panelGradient" x1="0%" x2="0%" y1="0%" y2="100%">
              <stop offset="0%" stopColor="#ff8bc7" />
              <stop offset="100%" stopColor="#d94c97" />
            </linearGradient>
          </defs>
        </svg>
      </div>
    ),
    size
  );
}
