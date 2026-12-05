import { useEffect, useMemo, useRef } from "react";
import { deckToCoreDefs } from "../../game/catalogToCore";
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
  const activeDeck = useMemo(
    () => decks.find((deck) => deck.id === activeDeckId) ?? decks[0] ?? null,
    [activeDeckId, decks],
  );
  const playerDeck = useMemo(() => (activeDeck ? deckToCoreDefs(activeDeck) : []), [activeDeck]);

  const setupRef = useRef<BattleSetup>({});
  setupRef.current = {
    playerDeck: playerDeck.length > 0 ? playerDeck : undefined,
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
      <div ref={ref} style={{ width: "100%", height: "100%" }} />
    </>
  );
}
