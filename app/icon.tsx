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
          background: "linear-gradient(145deg, #ff7a18 0%, #ffc564 50%, #1aa391 100%)",
          display: "flex",
          height: "100%",
          justifyContent: "center",
          width: "100%"
        }}
      >
        <div
          style={{
            alignItems: "center",
            border: "14px solid rgba(255,255,255,0.32)",
            borderRadius: 88,
            color: "white",
            display: "flex",
            fontFamily: "system-ui",
            fontSize: 180,
            fontWeight: 700,
            height: 360,
            justifyContent: "center",
            letterSpacing: "-12px",
            width: 360
          }}
        >
          ZT
        </div>
      </div>
    ),
    size
  );
}
