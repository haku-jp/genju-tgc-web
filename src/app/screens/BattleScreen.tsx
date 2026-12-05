import { useEffect, useMemo, useRef } from "react";
import { buildGuildStarterEnemyDeck, resolveBattleDeck } from "../../game/catalogToCore";
import { createGame } from "../../game/createGame";
import type { BattleSetup } from "../../game/bridge";
import { useSaveStore } from "../save/store";
import { useAppStore } from "../store";
import { buttonStyle } from "./styles";

export function BattleScreen() {
  const ref = useRef<HTMLDivElement>(null);
  const setScreen = useAppStore((state) => state.setScreen);
  const decks = useSaveStore((state) => state.decks);
  const activeDeckId = useSaveStore((state) => state.activeDeckId);
  const collection = useSaveStore((state) => state.collection);
  const activeDeck = useMemo(
    () => decks.find((deck) => deck.id === activeDeckId) ?? decks[0] ?? null,
    [activeDeckId, decks],
  );
  const resolvedPlayer = useMemo(
    () => resolveBattleDeck(activeDeck, collection),
    [activeDeck, collection],
  );
  const enemyDeck = useMemo(() => buildGuildStarterEnemyDeck(), []);

  const setupRef = useRef<BattleSetup>({});
  setupRef.current = {
    playerDeck: resolvedPlayer.deck,
    enemyDeck,
  };

  useEffect(() => {
    if (!ref.current) {
      return;
    }
    const game = createGame(ref.current, {
      getSetup: () => setupRef.current,
      onExitToLobby: () => setScreen("lobby"),
    });
    return () => {
      game.destroy(true);
    };
  }, [setScreen]);

  return (
    <>
      <button
        style={{
          ...buttonStyle,
          position: "fixed",
          right: 12,
          top: 6,
          minWidth: 88,
          width: "auto",
          height: 30,
          minHeight: 30,
          padding: "0 14px",
          fontSize: 13,
          zIndex: 10,
        }}
        onClick={() => setScreen("lobby")}
      >
        ロビーへ
      </button>
      {resolvedPlayer.usedFallback && resolvedPlayer.reason && (
        <div
          style={{
            position: "fixed",
            left: "50%",
            top: 44,
            transform: "translateX(-50%)",
            zIndex: 9,
            background: "rgba(20,26,36,0.92)",
            border: "1px solid #e8c870",
            color: "#e8c870",
            borderRadius: 6,
            padding: "4px 10px",
            fontSize: 12,
            pointerEvents: "none",
          }}
        >
          {resolvedPlayer.reason}
        </div>
      )}
      <div ref={ref} style={{ width: "100%", height: "100%" }} />
    </>
  );
}
