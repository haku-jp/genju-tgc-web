import { useState } from "react";
import { CARDS, type CardDef } from "../../data/cards";
import { useAppStore } from "../store";
import { CardDetailModal, RARITY_BORDER, TYPE_BAND, TYPE_LABEL } from "./CardDetailModal";
import { buttonStyle, screenStyle } from "./styles";

const text = {
  title: "\u30b3\u30ec\u30af\u30b7\u30e7\u30f3\uff08\u56f3\u9451\uff09",
  backToLobby: "\u30ed\u30d3\u30fc\u3078\u623b\u308b",
};

export function CollectionScreen() {
  const setScreen = useAppStore((state) => state.setScreen);
  const [selectedCard, setSelectedCard] = useState<CardDef | null>(null);

  return (
    <section
      style={{
        ...screenStyle,
        alignItems: "stretch",
        justifyContent: "flex-start",
        gap: 16,
        padding: 20,
        boxSizing: "border-box",
        overflow: "hidden",
      }}
    >
      <header
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 16,
          flexWrap: "wrap",
        }}
      >
        <h1 style={{ margin: 0, fontSize: 32, lineHeight: 1.1 }}>{text.title}</h1>
        <button style={buttonStyle} onClick={() => setScreen("lobby")}>
          {text.backToLobby}
        </button>
      </header>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))",
          gap: 12,
          overflowY: "auto",
          padding: "2px 2px 10px",
        }}
      >
        {CARDS.map((card) => (
          <CardTile key={card.id} card={card} onClick={() => setSelectedCard(card)} />
        ))}
      </div>

      {selectedCard && <CardDetailModal card={selectedCard} onClose={() => setSelectedCard(null)} />}
    </section>
  );
}

interface CardTileProps {
  card: CardDef;
  onClick(): void;
}

function CardTile({ card, onClick }: CardTileProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        position: "relative",
        width: "100%",
        minHeight: 250,
        boxSizing: "border-box",
        border: `2px solid ${RARITY_BORDER[card.rarity]}`,
        borderRadius: 8,
        background: "#141a24",
        color: "#e8e0d0",
        padding: 8,
        cursor: "pointer",
        overflow: "hidden",
        boxShadow: "inset 0 1px 0 rgba(255,255,255,0.14), 0 10px 24px rgba(0,0,0,0.32)",
        display: "flex",
        flexDirection: "column",
        gap: 8,
        font: "700 13px system-ui, sans-serif",
        textAlign: "left",
      }}
    >
      <div
        style={{
          position: "absolute",
          top: 8,
          left: 8,
          zIndex: 2,
          minWidth: 30,
          height: 30,
          borderRadius: 999,
          background: "#3da9fc",
          color: "#ffffff",
          display: "grid",
          placeItems: "center",
          fontSize: 17,
          fontWeight: 900,
          boxShadow: "0 2px 8px rgba(0,0,0,0.4)",
        }}
      >
        {card.cost}
      </div>
      <div
        style={{
          position: "absolute",
          top: 9,
          right: 8,
          zIndex: 2,
          padding: "3px 7px",
          borderRadius: 999,
          background: TYPE_BAND[card.type],
          color: card.type === "equip" ? "#0b0e14" : "#ffffff",
          fontSize: 12,
          fontWeight: 900,
        }}
      >
        {TYPE_LABEL[card.type]}
      </div>
      <div
        style={{
          width: "100%",
          height: 160,
          minHeight: 160,
          flex: "0 0 160px",
          border: "1px solid #2a3344",
          borderRadius: 5,
          background: "#141a24",
          overflow: "hidden",
          display: "grid",
          placeItems: "center",
          boxShadow: "inset 0 1px 0 rgba(255,255,255,0.1)",
        }}
      >
        {card.art ? (
          <img
            src={card.art}
            alt={card.name}
            style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
          />
        ) : (
          <span style={{ color: "#8b97a6", fontSize: 13, letterSpacing: 0 }}>No Art</span>
        )}
      </div>
      <div
        style={{
          display: "grid",
          alignContent: "space-between",
          gap: 6,
        }}
      >
        <div style={{ color: "#8b97a6", fontSize: 11, fontWeight: 800 }}>{card.rarity}</div>
        <div
          style={{
            lineHeight: 1.25,
            fontSize: 14,
            color: "#e8e0d0",
            overflow: "hidden",
            display: "-webkit-box",
            WebkitBoxOrient: "vertical",
            WebkitLineClamp: 2,
          }}
        >
          {card.name}
        </div>
        {card.type === "genju" && (
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 6, fontSize: 13 }}>
            <strong>ATK {card.attack}</strong>
            <strong style={{ color: "#9fe6b0" }}>HP {card.health}</strong>
          </div>
        )}
      </div>
    </button>
  );
}
