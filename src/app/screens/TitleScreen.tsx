import { useAppStore } from "../store";

export function TitleScreen() {
  const setScreen = useAppStore((state) => state.setScreen);

  return (
    <section
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        background: "#0b0e14",
        color: "#e8e0d0",
      }}
    >
      <img
        src={`${import.meta.env.BASE_URL}bg/battlefield.webp`}
        alt=""
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          objectFit: "cover",
          opacity: 0.34,
          filter: "brightness(0.82) saturate(0.95)",
          pointerEvents: "none",
        }}
      />
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: 0,
          background:
            "radial-gradient(65% 58% at 50% 44%, rgba(232,200,112,0.14), rgba(11,14,20,0.82) 70%, #080b10 100%)",
          pointerEvents: "none",
        }}
      />

      <div
        className="g-panel"
        style={{
          position: "relative",
          zIndex: 1,
          width: "min(520px, calc(100% - 36px))",
          padding: "42px 32px",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          textAlign: "center",
          gap: 18,
          borderColor: "rgba(232, 200, 112, 0.42)",
          background: "rgba(12, 17, 27, 0.84)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            color: "#e8c870",
            fontSize: 12,
            fontWeight: 700,
            letterSpacing: "0.22em",
          }}
        >
          <span style={{ width: 28, height: 1, background: "linear-gradient(90deg, transparent, #e8c870)" }} />
          GUILD ARCHIVE
          <span style={{ width: 28, height: 1, background: "linear-gradient(270deg, transparent, #e8c870)" }} />
        </div>

        <h1
          style={{
            margin: 0,
            fontFamily: '"Hiragino Mincho ProN", "Yu Mincho", Georgia, serif',
            fontSize: "clamp(40px, 6vw, 56px)",
            letterSpacing: "0.08em",
            color: "#f7efe0",
            textShadow: "0 0 28px rgba(232, 200, 112, 0.28), 0 4px 12px rgba(0, 0, 0, 0.65)",
          }}
        >
          幻獣TGC
        </h1>

        <p style={{ margin: 0, color: "#9ba8b8", fontSize: 14, letterSpacing: "0.06em" }}>
          幻獣保護調査ギルド — Tactical Grid Card Game
        </p>

        <div style={{ width: "68%", height: 1, background: "linear-gradient(90deg, transparent, rgba(232,200,112,0.45), transparent)" }} />

        <button
          type="button"
          className="g-btn g-btn--primary"
          style={{ minWidth: 210, minHeight: 48, fontSize: 17, marginTop: 4 }}
          onClick={() => setScreen("lobby")}
        >
          はじめる
        </button>
      </div>
    </section>
  );
}
