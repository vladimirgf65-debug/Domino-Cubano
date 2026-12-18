import React, { useEffect, useMemo, useRef, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  Alert, SafeAreaView, ScrollView, StatusBar, StyleSheet, Text, View, Pressable, TextInput,
} from "react-native";
import { analyzeMoves, ALL_TILES, displayTile, legalMoves, tileFromId, recommendWithRolloutsAsync, EXACT_ENDGAME_THRESHOLD } from "./src/analysis";
import { parseGameState, serializeGameState } from "./src/persistence";

const COLORS = {
  bg: "#071B16", panel: "#102A22", panel2: "#17372B", felt: "#0B3829",
  line: "#315B48", cream: "#F4EBD7", muted: "#AFC4B5", lime: "#C7F36B",
  gold: "#EACB86", red: "#F09B86",
};
const SAMPLE_HAND = [99, 79, 48, 26, 55, 14, 3, 22, 1, 0];
const GAME_STORAGE_KEY = "domino-cubano.game.v1";

type GameSnapshot = {
  hand: number[];
  left: number | null;
  right: number | null;
  playedBy: number[][];
  playedTiles: number[];
  forbidden: Set<number>[];
  turn: number;
  selected: number | null;
  history: string[];
  isDemo: boolean;
  openingPlayer: number;
  pickerOpen: boolean;
  handEditOpen: boolean;
  openingEditOpen: boolean;
};

function Tile({ id, selected = false, compact = false, onPress }: {
  id: number; selected?: boolean; compact?: boolean; onPress?: () => void;
}) {
  const [a, b] = tileFromId(id);
  return (
    <Pressable onPress={onPress} style={[
      styles.tile, compact && styles.tileCompact, selected && styles.tileSelected,
    ]}>
      <Text style={[styles.tileNumber, compact && styles.tileNumberSmall]}>{a}</Text>
      <View style={styles.tileDivider} />
      <Text style={[styles.tileNumber, compact && styles.tileNumberSmall]}>{b}</Text>
    </Pressable>
  );
}

function Pill({ children, active = false, onPress }: any) {
  return (
    <Pressable onPress={onPress} style={[styles.pill, active && styles.pillActive]}>
      <Text style={[styles.pillText, active && styles.pillTextActive]}>{children}</Text>
    </Pressable>
  );
}

export default function App() {
  const [hand, setHand] = useState<number[]>(SAMPLE_HAND);
  const [left, setLeft] = useState<number | null>(9);
  const [right, setRight] = useState<number | null>(6);
  const [playedBy, setPlayedBy] = useState<number[][]>([[], [], [], [69]]);
  const [playedTiles, setPlayedTiles] = useState<number[]>([69]);
  const [forbidden, setForbidden] = useState<Set<number>[]>([new Set(), new Set(), new Set(), new Set()]);
  const [turn, setTurn] = useState(0);
  const [selected, setSelected] = useState<number | null>(79);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [handEditOpen, setHandEditOpen] = useState(false);
  const [openingEditOpen, setOpeningEditOpen] = useState(false);
  const [openingPlayer, setOpeningPlayer] = useState(3);
  const [isDemo, setIsDemo] = useState(true);
  const [result, setResult] = useState<ReturnType<typeof analyzeMoves> | null>(null);
  const [rolloutResult, setRolloutResult] = useState<Awaited<ReturnType<typeof recommendWithRolloutsAsync>> | null>(null);
  const [simulationCount, setSimulationCount] = useState("100");
  const [simulationRunning, setSimulationRunning] = useState(false);
  const [simulationProgress, setSimulationProgress] = useState(0);
  const simulationCancelRef = useRef(false);
  const simulationJobIdRef = useRef(0);
  const [history, setHistory] = useState<string[]>(["J3: 9–6 · apertura de ejemplo"]);
  const [undoStack, setUndoStack] = useState<GameSnapshot[]>([]);
  const [storageReady, setStorageReady] = useState(false);
  const persistQueueRef = useRef<Promise<void>>(Promise.resolve());

  // Recupera la partida guardada en el propio teléfono. No requiere Internet.
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(GAME_STORAGE_KEY);
        if (raw) {
          const saved = parseGameState(raw);
          if (saved) {
            setHand(saved.hand);
            setLeft(saved.left);
            setRight(saved.right);
            setPlayedBy(saved.playedBy);
            setPlayedTiles(saved.playedTiles);
            setForbidden(saved.forbidden.map(row => new Set(row)));
            setTurn(saved.turn);
            setHistory(saved.history);
            setIsDemo(saved.isDemo);
            setOpeningPlayer(saved.openingPlayer);
            setSelected(null);
            setUndoStack([]);
          } else {
            await AsyncStorage.removeItem(GAME_STORAGE_KEY);
          }
        }
      } catch (error) {
        console.warn("No se pudo recuperar la partida guardada:", error);
      } finally {
        if (active) setStorageReady(true);
      }
    })();
    return () => { active = false; };
  }, []);

  // Serializa las escrituras para que una partida más antigua no sobrescriba la nueva.
  useEffect(() => {
    if (!storageReady) return;
    const snapshot = serializeGameState({
      hand, left, right, playedBy, playedTiles,
      forbidden: forbidden.map(row => [...row]),
      turn, history, isDemo, openingPlayer,
    });
    persistQueueRef.current = persistQueueRef.current
      .catch(() => undefined)
      .then(() => AsyncStorage.setItem(GAME_STORAGE_KEY, snapshot))
      .catch(error => console.warn("No se pudo guardar la partida localmente:", error));
  }, [storageReady, hand, left, right, playedBy, playedTiles, forbidden, turn, history, isDemo, openingPlayer]);
  const knownPlayed = useMemo(() => new Set(playedBy.flat()), [playedBy]);
  const used = useMemo(() => new Set([...hand, ...knownPlayed]), [hand, knownPlayed]);
  const currentLegal = legalMoves(hand, left, right);

  function cancelSimulationForGameChange() {
    simulationCancelRef.current = true;
    simulationJobIdRef.current += 1;
    setSimulationRunning(false);
  }

  function saveUndoPoint() {
    const snapshot: GameSnapshot = {
      hand: [...hand],
      left,
      right,
      playedBy: playedBy.map(row => [...row]),
      playedTiles: [...playedTiles],
      forbidden: forbidden.map(row => new Set(row)),
      turn,
      selected,
      history: [...history],
      isDemo,
      openingPlayer,
      pickerOpen,
      handEditOpen,
      openingEditOpen,
    };
    setUndoStack(current => [...current.slice(-99), snapshot]);
  }

  function undoLastAction() {
    if (undoStack.length === 0) {
      Alert.alert("Nada que deshacer", "Todavía no has registrado ninguna jugada ni pase.");
      return;
    }
    cancelSimulationForGameChange();
    const snapshot = undoStack[undoStack.length - 1];
    setHand([...snapshot.hand]);
    setLeft(snapshot.left);
    setRight(snapshot.right);
    setPlayedBy(snapshot.playedBy.map(row => [...row]));
    setPlayedTiles([...snapshot.playedTiles]);
    setForbidden(snapshot.forbidden.map(row => new Set(row)));
    setTurn(snapshot.turn);
    setSelected(snapshot.selected);
    setHistory([...snapshot.history]);
    setIsDemo(snapshot.isDemo);
    setOpeningPlayer(snapshot.openingPlayer);
    setPickerOpen(snapshot.pickerOpen);
    setHandEditOpen(snapshot.handEditOpen);
    setOpeningEditOpen(snapshot.openingEditOpen);
    setUndoStack(current => current.slice(0, -1));
    setResult(null);
    setRolloutResult(null);
    setSimulationProgress(0);
  }

  function resetDemo() {
    cancelSimulationForGameChange();
    simulationCancelRef.current = true;
    setUndoStack([]);
    setHand(SAMPLE_HAND);
    setLeft(9); setRight(6);
    setPlayedBy([[], [], [], [69]]);
    setPlayedTiles([69]);
    setForbidden([new Set(), new Set(), new Set(), new Set()]);
    setTurn(0); setSelected(79); setPickerOpen(false); setHandEditOpen(false); setOpeningEditOpen(false); setOpeningPlayer(3); setIsDemo(true);
    setResult(null); setRolloutResult(null); setHistory(["J3: 9–6 · apertura de ejemplo"]);
  }

  function playSelected(side: "L" | "R") {
    if (selected === null) {
      Alert.alert("Selecciona una ficha", "Toca una ficha antes de registrarla.");
      return;
    }
    const moves = legalMoves(hand, left, right);
    if (turn === 0 && !moves.some(m => m.tile === selected && m.side === side)) {
      Alert.alert("Jugada no válida", "Esa ficha no conecta con el extremo elegido.");
      return;
    }
    if (turn !== 0) {
      const [a, b] = tileFromId(selected);
      if (left !== null && right !== null && ![a, b].includes(side === "L" ? left : right)) {
        Alert.alert("Jugada no válida", "La ficha no conecta con ese extremo.");
        return;
      }
    }
    saveUndoPoint();
    cancelSimulationForGameChange();
    const [a, b] = tileFromId(selected);
    const newLeft = left === null ? a : side === "L" ? (a === left ? b : a) : left;
    const newRight = right === null ? b : side === "R" ? (a === right ? b : a) : right;
    const nextPlayed = playedBy.map(row => [...row]);
    nextPlayed[turn].push(selected);
    setPlayedBy(nextPlayed);
    setPlayedTiles([...playedTiles, selected]);
    if (turn === 0) setHand(hand.filter(t => t !== selected));
    setLeft(newLeft); setRight(newRight);
    setHistory([(`J${turn}: ${displayTile(selected)} · ${side === "L" ? "izquierda" : "derecha"}`), ...history].slice(0, 6));
    setTurn((turn + 1) % 4);
    setIsDemo(false);
    setSelected(null); setPickerOpen(false); setResult(null); setRolloutResult(null);
  }

  function registerPass() {
    if (left === null || right === null) {
      Alert.alert("Todavía no hay mesa", "Primero debe abrirse la partida.");
      return;
    }
    if (turn === 0 && currentLegal.length > 0) {
      Alert.alert("No puedes pasar", "Todavía tienes fichas legales en tu mano.");
      return;
    }
    saveUndoPoint();
    cancelSimulationForGameChange();
    const nextForbidden = forbidden.map(row => new Set(row));
    for (const tile of ALL_TILES) {
      const [a, b] = tileFromId(tile);
      if (a === left || b === left || a === right || b === right) nextForbidden[turn].add(tile);
    }
    setForbidden(nextForbidden);
    setHistory([(`J${turn}: PASÓ`), ...history].slice(0, 6));
    setTurn((turn + 1) % 4);
    setIsDemo(false);
    setSelected(null); setPickerOpen(false); setResult(null); setRolloutResult(null);
  }

  function chooseOpening(tile: number) {
    if (history.length > 1) {
      Alert.alert("La partida ya avanzó", "Solo puedes cambiar la apertura antes de registrar otra jugada o pase.");
      return;
    }
    cancelSimulationForGameChange();
    setUndoStack([]);
    const previousOpener = playedBy.findIndex(row => row.length > 0);
    const previousOpening = previousOpener >= 0 ? playedBy[previousOpener][0] : undefined;
    let nextHand = [...hand];
    if (previousOpener === 0 && previousOpening !== undefined) nextHand.push(previousOpening);
    if (openingPlayer === 0 && !nextHand.includes(tile)) {
      Alert.alert("Ficha no disponible", "Si tú abres, debes elegir una de tus fichas.");
      return;
    }
    if (openingPlayer !== 0 && nextHand.includes(tile)) {
      Alert.alert("Ficha en tu mano", "Un rival no puede abrir con una ficha que tienes tú.");
      return;
    }
    if (openingPlayer === 0) nextHand = nextHand.filter(t => t !== tile);
    setHand(nextHand.sort((a, b) => a - b));
    const [a, b] = tileFromId(tile);
    const nextPlayed: number[][] = [[], [], [], []];
    nextPlayed[openingPlayer] = [tile];
    setPlayedBy(nextPlayed);
    setPlayedTiles([tile]);
    setLeft(a); setRight(b);
    setTurn((openingPlayer + 1) % 4);
    setHistory([`J${openingPlayer}: ${displayTile(tile)} · apertura`]);
    setSelected(null);
    setPickerOpen(false);
    setOpeningEditOpen(false);
    setHandEditOpen(false);
    setIsDemo(false);
    setResult(null);
    setRolloutResult(null);
  }

  function toggleHandTile(tile: number) {
    if (turn !== 0 || history.length > 1 || playedBy[0].length > 0) {
      Alert.alert("La mano ya está en juego", "La edición de la mano solo se permite antes de que juegues tu primera ficha.");
      return;
    }
    cancelSimulationForGameChange();
    setUndoStack([]);
    if (hand.includes(tile)) {
      setHand(hand.filter(t => t !== tile));
    } else {
      const limit = 10 - playedBy[0].length;
      if (hand.length >= limit) {
        Alert.alert("Mano completa", "Una mano cubana comienza con diez fichas.");
        return;
      }
      if (knownPlayed.has(tile)) {
        Alert.alert("Ficha ya jugada", "Esa ficha ya está registrada en la mesa.");
        return;
      }
      setHand([...hand, tile].sort((a, b) => a - b));
    }
    setIsDemo(false);
    setResult(null);
    setRolloutResult(null);
  }

  function runAnalysis() {
    if (turn !== 0) {
      Alert.alert("Espera tu turno", "El análisis recomienda jugadas cuando te corresponde jugar a ti.");
      return;
    }
    try {
      const analysis = analyzeMoves(hand, playedBy, forbidden, left, right, turn);
      setResult(analysis);
      setRolloutResult(null);
      if (!analysis.candidates.length) Alert.alert("Sin jugadas", "No tienes fichas legales en este turno.");
    } catch (error: any) {
      Alert.alert("No se pudo analizar", error?.message ?? "Revisa las fichas y los pases registrados.");
    }
  }

  async function runSimulation() {
    if (simulationRunning) {
      simulationCancelRef.current = true;
      return;
    }
    if (turn !== 0) {
      Alert.alert("Espera tu turno", "La simulación compara jugadas cuando te corresponde jugar a ti.");
      return;
    }
    const count = Number(simulationCount.trim());
    if (!Number.isSafeInteger(count) || count < 1) {
      Alert.alert("Cantidad inválida", "Escribe un número entero mayor que cero.");
      return;
    }
    simulationCancelRef.current = false;
    const jobId = ++simulationJobIdRef.current;
    setSimulationProgress(0);
    setRolloutResult(null);
    setSimulationRunning(true);
    try {
      const exact = analyzeMoves(hand, playedBy, forbidden, left, right, turn);
      setResult(exact);
      const analysis = await recommendWithRolloutsAsync(
        hand, playedBy, forbidden, left, right, count, 20261218,
        completed => {
          if (jobId === simulationJobIdRef.current) setSimulationProgress(completed);
        },
        () => simulationCancelRef.current,
      );
      if (jobId === simulationJobIdRef.current) setRolloutResult(analysis);
    } catch (error: any) {
      if (jobId === simulationJobIdRef.current) {
        Alert.alert("No se pudo simular", error?.message ?? "Revisa la información registrada.");
      }
    } finally {
      if (jobId === simulationJobIdRef.current) setSimulationRunning(false);
    }
  }

  const best = result?.candidates[0];
  const currentSeat = ["TÚ", "RIVAL", "PAREJA", "RIVAL"][turn];

  if (!storageReady) {
    return (
      <SafeAreaView style={styles.safe}>
        <StatusBar barStyle="light-content" />
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24 }}>
          <Text style={styles.title}>DOMINÓ CUBANO</Text>
          <Text style={styles.emptyBody}>RECUPERANDO TU PARTIDA GUARDADA...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="light-content" />
      <ScrollView contentContainerStyle={styles.page}>
        <View style={styles.header}>
          <View>
            <Text style={styles.kicker}>DOBLE NUEVE · PAREJAS</Text>
            <Text style={styles.title}>DOMINÓ <Text style={styles.titleAccent}>CUBANO</Text></Text>
          </View>
          <View style={styles.localBadge}><View style={styles.dot} /><Text style={styles.localText}>LOCAL</Text></View>
        </View>

        <View style={styles.statusRow}>
          <Text style={styles.statusLabel}>{isDemo ? "PARTIDA DE EJEMPLO" : "PARTIDA EN CURSO"}</Text>
          <Text style={styles.statusRight}>10 fichas · sin robo</Text>
        </View>

        <View style={styles.board}>
          <View style={styles.seatsRow}>
            <View style={styles.seat}><Text style={styles.seatRole}>RIVAL</Text><Text style={styles.seatCount}>{10 - playedBy[1].length} fichas</Text></View>
            <View style={[styles.seat, turn === 2 && styles.seatTurn]}><Text style={styles.seatRole}>TU PAREJA</Text><Text style={styles.seatCount}>{10 - playedBy[2].length} fichas</Text></View>
          </View>
          <View style={styles.tableCenter}>
            <Text style={styles.tableCaption}>EXTREMOS DE LA MESA</Text>
            <View style={styles.endsRow}>
              <View style={styles.endBox}><Text style={styles.endLabel}>IZQ.</Text><Text style={styles.endNumber}>{left ?? "—"}</Text></View>
              <Text style={styles.chain}>···</Text>
              <View style={styles.centerMark}><Text style={styles.centerGlyph}>✦</Text><Text style={styles.centerName}>MESA</Text></View>
              <Text style={styles.chain}>···</Text>
              <View style={styles.endBox}><Text style={styles.endLabel}>DER.</Text><Text style={styles.endNumber}>{right ?? "—"}</Text></View>
            </View>

            <View style={styles.chainTrack}>
              <Text style={styles.tableCaption}>FICHAS JUGADAS</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chainTiles}>
                {playedTiles.slice(-10).map((tile, index) => <Tile key={`${tile}-${index}`} id={tile} compact />)}
              </ScrollView>
            </View>
            <Text style={styles.turnText}>TURNO ACTUAL · {currentSeat}</Text>
          </View>
          <View style={styles.seatsRow}>
            <View style={[styles.seat, styles.seatYou, turn === 0 && styles.seatTurn]}><Text style={styles.seatRole}>TÚ · J0</Text><Text style={styles.seatCount}>{hand.length} fichas</Text></View>
            <View style={[styles.seat, turn === 3 && styles.seatTurn]}><Text style={styles.seatRole}>RIVAL</Text><Text style={styles.seatCount}>{10 - playedBy[3].length} fichas</Text></View>
          </View>
        </View>

        <View style={styles.sectionHead}>
          <Text style={styles.sectionTitle}>MIS FICHAS</Text>
          <Text style={styles.sectionMeta}>{hand.length} restantes</Text>
        </View>
        <Pill active={handEditOpen} onPress={() => {
          if (playedBy[0].length > 0) {
            Alert.alert("La mano ya está en juego", "No se puede editar después de registrar tu primera jugada.");
            return;
          }
          setHandEditOpen(!handEditOpen);
        }}>{handEditOpen ? "Terminar edición" : "Editar mis fichas"}</Pill>
        {handEditOpen && (
          <View style={styles.pickerPanel}>
            <Text style={styles.pickerTitle}>TOCA PARA AÑADIR O QUITAR · MÁXIMO 10</Text>
            <View style={styles.pickerGrid}>
              {ALL_TILES.filter(t => !knownPlayed.has(t)).map(tile =>
                <Tile key={tile} id={tile} compact selected={hand.includes(tile)} onPress={() => toggleHandTile(tile)} />,
              )}
            </View>
          </View>
        )}
        <Pill active={openingEditOpen} onPress={() => {
          if (history.length > 1) {
            Alert.alert("La partida ya avanzó", "La apertura solo se puede cambiar antes de registrar otras jugadas.");
            return;
          }
          setOpeningEditOpen(!openingEditOpen);
        }}>{openingEditOpen ? "Cerrar apertura" : "Editar apertura y quién salió"}</Pill>
        {openingEditOpen && (
          <View style={styles.pickerPanel}>
            <Text style={styles.pickerTitle}>¿QUIÉN ABRIÓ LA PARTIDA?</Text>
            <View style={styles.actionRow}>
              {[0, 1, 2, 3].map(player => (
                <Pill key={player} active={openingPlayer === player} onPress={() => setOpeningPlayer(player)}>
                  {["Tú J0", "Rival J1", "Pareja J2", "Rival J3"][player]}
                </Pill>
              ))}
            </View>
            <Text style={styles.pickerTitle}>ELIGE LA FICHA DE APERTURA</Text>
            <View style={styles.pickerGrid}>
              {ALL_TILES.filter(tile => openingPlayer === 0 ? hand.includes(tile) : !hand.includes(tile)).map(tile =>
                <Tile key={tile} id={tile} compact selected={playedBy[openingPlayer]?.includes(tile)} onPress={() => chooseOpening(tile)} />,
              )}
            </View>
          </View>
        )}
        <View style={styles.hand}>
          {hand.map(tile => <Tile key={tile} id={tile} selected={selected === tile} onPress={() => setSelected(tile)} />)}
          {hand.length === 0 && <Text style={styles.empty}>No quedan fichas en tu mano.</Text>}
        </View>

        {turn !== 0 && (
          <View style={styles.pickerPanel}>
            <View style={styles.pickerHeader}>
              <Text style={styles.pickerTitle}>REGISTRAR FICHA DEL JUGADOR {turn}</Text>
              <Pill active={pickerOpen} onPress={() => setPickerOpen(!pickerOpen)}>{pickerOpen ? "Cerrar" : "Elegir ficha"}</Pill>
            </View>
            {pickerOpen && <View style={styles.pickerGrid}>
              {ALL_TILES.filter(t => !used.has(t) && !forbidden[turn].has(t)).map(tile =>
                <Tile key={tile} id={tile} compact selected={selected === tile} onPress={() => setSelected(tile)} />,
              )}
            </View>}
          </View>
        )}

        <View style={styles.actions}>
          <Pressable style={styles.primaryButton} onPress={runAnalysis}>
            <Text style={styles.primaryButtonText}>✦  ANALIZAR MEJORES JUGADAS</Text>
          </Pressable>
          <View style={styles.simulationBox}>
            <View style={styles.simulationInputRow}>
              <Text style={styles.simulationLabel}>SIMULACIONES</Text>
              <TextInput
                value={simulationCount}
                onChangeText={setSimulationCount}
                editable={!simulationRunning}
                keyboardType="number-pad"
                style={styles.simulationInput}
                accessibilityLabel="Cantidad de partidas simuladas"
              />
            </View>
            <Text style={styles.simulationHint}>
              {simulationRunning
                ? `Analizando: ${simulationProgress} / ${Number(simulationCount.trim()) || 0} partidas completadas`
                : "Puedes detener el cálculo cuando quieras. El tiempo y la memoria disponibles dependen de tu teléfono."}
            </Text>
            <Pressable style={styles.simulationButton} onPress={runSimulation}>
              <Text style={styles.simulationButtonText}>{simulationRunning ? "DETENER ANÁLISIS" : "EVALUAR CON PARTIDAS SIMULADAS"}</Text>
            </Pressable>
          </View>
          <View style={styles.actionRow}>
            <Pressable style={styles.secondaryButton} onPress={() => playSelected("L")}><Text style={styles.secondaryText}>Jugar izquierda</Text></Pressable>
            <Pressable style={styles.secondaryButton} onPress={() => playSelected("R")}><Text style={styles.secondaryText}>Jugar derecha</Text></Pressable>
          </View>
          <View style={styles.actionRow}>
            <Pressable style={styles.passButton} onPress={registerPass}><Text style={styles.passText}>Registrar pase</Text></Pressable>
            <Pressable
              style={[styles.secondaryButton, undoStack.length === 0 && styles.buttonDisabled]}
              onPress={undoLastAction}
              disabled={undoStack.length === 0}
              accessibilityLabel="Deshacer la última jugada o pase"
            >
              <Text style={styles.secondaryText}>Deshacer ({undoStack.length})</Text>
            </Pressable>
          </View>
          <Pressable style={styles.resetButtonFull} onPress={resetDemo}>
            <Text style={styles.resetText}>Reiniciar ejemplo</Text>
          </Pressable>
        </View>

        <View style={styles.analysisCard}>
          <View style={styles.sectionHead}>
            <Text style={styles.sectionTitle}>RECOMENDACIÓN</Text>
            <Text style={styles.sectionMeta}>ANÁLISIS LOCAL</Text>
          </View>
          {!best ? (
            <View style={styles.emptyAnalysis}>
              <Text style={styles.spark}>✦</Text>
              <Text style={styles.emptyTitle}>Calcula tu mejor jugada</Text>
              <Text style={styles.emptyBody}>Se comparan las fichas legales y los repartos compatibles con los pases conocidos.</Text>
            </View>
          ) : (
            <View>
              <View style={styles.bestMove}>
                <View><Text style={styles.bestLabel}>PRIMERA OPCIÓN</Text><Text style={styles.bestTile}>{best.display}</Text></View>
                <View style={styles.bestSide}><Text style={styles.bestSideLabel}>EXTREMO</Text><Text style={styles.bestSideValue}>{best.side === "L" ? "IZQUIERDA" : "DERECHA"}</Text></View>
              </View>
              <Text style={styles.analysisNote}>Ventaja de iniciativa estimada de la pareja: {(best.teamEdge * 100).toFixed(1)} puntos · {best.compatibleDeals} repartos compatibles</Text>
              {result?.candidates.map((item, index) => (
                <View key={item.tile + item.side} style={styles.candidateRow}>
                  <Text style={styles.rank}>{index + 1}</Text>
                  <Text style={styles.candidateName}>{item.display} · {item.side === "L" ? "Izq." : "Der."}</Text>
                  <Text style={styles.candidatePercent}>{(item.blockedProbability * 100).toFixed(1)}% bloqueo</Text>
                </View>
              ))}
              {rolloutResult && (
                <View style={styles.rolloutPanel}>
                  <Text style={styles.rolloutTitle}>{rolloutResult.cancelled ? "ANÁLISIS DETENIDO" : "RESULTADO DE SIMULACIÓN"} · {rolloutResult.simulations} / {rolloutResult.requestedSimulations} PARTIDAS</Text>
                  {rolloutResult.candidates.slice(0, 5).map((item, index) => (
                    <View key={item.tile + item.side} style={styles.candidateRow}>
                      <Text style={styles.rank}>{index + 1}</Text>
                      <Text style={styles.candidateName}>{item.display} · {item.side === "L" ? "Izq." : "Der."}</Text>
                      <Text style={styles.candidatePercent}>{(item.winRate * 100).toFixed(1)}% gana</Text>
                    </View>
                  ))}
                  <Text style={styles.analysisNote}>Continuaciones con minimax exacto: {rolloutResult.exactEndgameRollouts} de {rolloutResult.totalRollouts} evaluaciones.</Text>
                  <Text style={styles.analysisNote}>La simulación usa una política heurística durante la partida y minimax exacto cuando quedan {EXACT_ENDGAME_THRESHOLD} fichas o menos en cada reparto completo muestreado. La comparación entre repartos ocultos sigue siendo una estimación, no una garantía de victoria.</Text>
                </View>
              )}
            </View>
          )}
        </View>

        <View style={styles.historyCard}>
          <Text style={styles.sectionTitle}>MOVIMIENTOS RECIENTES</Text>
          {history.map((item, index) => <Text key={index} style={styles.historyItem}>{item}</Text>)}
        </View>
        <Text style={styles.footer}>Motor combinatorio local · No necesita internet durante la partida</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  page: { padding: 18, paddingBottom: 42, gap: 16 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingTop: 8 },
  kicker: { color: COLORS.gold, fontSize: 10, letterSpacing: 2, fontWeight: "800" },
  title: { color: COLORS.cream, fontSize: 25, fontWeight: "900", letterSpacing: 0.5, marginTop: 4 },
  titleAccent: { color: COLORS.lime },
  localBadge: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: COLORS.panel2, borderColor: COLORS.line, borderWidth: 1, borderRadius: 30, paddingHorizontal: 12, paddingVertical: 8 },
  dot: { width: 7, height: 7, borderRadius: 5, backgroundColor: COLORS.lime },
  localText: { color: COLORS.lime, fontSize: 10, fontWeight: "900", letterSpacing: 1.2 },
  statusRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  statusLabel: { color: COLORS.muted, fontSize: 10, letterSpacing: 1.1, fontWeight: "800" },
  statusRight: { color: COLORS.muted, fontSize: 11 },
  board: { backgroundColor: COLORS.felt, borderRadius: 22, borderWidth: 1, borderColor: COLORS.line, padding: 14, minHeight: 230, justifyContent: "space-between" },
  seatsRow: { flexDirection: "row", justifyContent: "space-between", gap: 10 },
  seat: { backgroundColor: "#0A2A20", borderWidth: 1, borderColor: COLORS.line, borderRadius: 12, padding: 10, minWidth: 102 },
  seatYou: { borderColor: COLORS.lime },
  seatTurn: { borderColor: COLORS.lime, backgroundColor: "#24442B" },
  seatRole: { color: COLORS.cream, fontSize: 10, fontWeight: "900", letterSpacing: 0.8 },
  seatCount: { color: COLORS.muted, fontSize: 11, marginTop: 4 },
  tableCenter: { alignItems: "center", paddingVertical: 13 },
  tableCaption: { color: "#9EBDAA", fontSize: 9, letterSpacing: 1.5, fontWeight: "800" },
  endsRow: { flexDirection: "row", alignItems: "center", marginTop: 10, gap: 6 },
  endBox: { width: 48, height: 54, backgroundColor: COLORS.cream, borderRadius: 9, justifyContent: "center", alignItems: "center" },
  endLabel: { color: "#536455", fontSize: 8, fontWeight: "800" },
  endNumber: { color: "#17291F", fontSize: 22, fontWeight: "900" },
  centerMark: { alignItems: "center", width: 54 },
  centerGlyph: { color: COLORS.gold, fontSize: 22 },
  centerName: { color: COLORS.cream, fontSize: 8, fontWeight: "900", letterSpacing: 1 },
  chain: { color: "#83A592", fontSize: 15, letterSpacing: 1 },
  turnText: { color: COLORS.lime, fontSize: 10, letterSpacing: 1.2, fontWeight: "900", marginTop: 12 },
  chainTrack: { width: "100%", alignItems: "center", marginTop: 10, gap: 6 },
  chainTiles: { gap: 5, paddingHorizontal: 4, alignItems: "center" },
  sectionHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  sectionTitle: { color: COLORS.cream, fontSize: 12, fontWeight: "900", letterSpacing: 1.4 },
  sectionMeta: { color: COLORS.muted, fontSize: 10, letterSpacing: 0.8 },
  hand: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  tile: { width: 61, height: 42, backgroundColor: COLORS.cream, borderRadius: 8, flexDirection: "row", alignItems: "center", justifyContent: "space-around", paddingHorizontal: 5, borderWidth: 2, borderColor: "#D6C9AF" },
  tileCompact: { width: 50, height: 34, borderRadius: 6 },
  tileSelected: { borderColor: COLORS.lime, backgroundColor: "#FFF6D8", transform: [{ translateY: -3 }] },
  tileNumber: { color: "#14261D", fontSize: 16, fontWeight: "900" },
  tileNumberSmall: { fontSize: 13 },
  tileDivider: { width: 1, height: "70%", backgroundColor: "#B5AA94" },
  empty: { color: COLORS.muted, fontSize: 12, padding: 12 },
  pickerPanel: { backgroundColor: COLORS.panel, borderRadius: 16, padding: 12, borderWidth: 1, borderColor: COLORS.line },
  pickerHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  pickerTitle: { color: COLORS.cream, fontSize: 10, fontWeight: "900", letterSpacing: 1 },
  pill: { borderRadius: 20, borderWidth: 1, borderColor: COLORS.line, paddingHorizontal: 12, paddingVertical: 7 },
  pillActive: { backgroundColor: COLORS.lime, borderColor: COLORS.lime },
  pillText: { color: COLORS.cream, fontSize: 10, fontWeight: "800" },
  pillTextActive: { color: COLORS.bg },
  pickerGrid: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 12 },
  actions: { gap: 9 },
  simulationBox: { backgroundColor: COLORS.panel, borderColor: COLORS.line, borderWidth: 1, borderRadius: 14, padding: 12, gap: 8 },
  simulationInputRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  simulationLabel: { color: COLORS.cream, fontSize: 10, fontWeight: "900", letterSpacing: 1 },
  simulationInput: { minWidth: 80, borderWidth: 1, borderColor: COLORS.line, borderRadius: 8, color: COLORS.cream, paddingHorizontal: 10, paddingVertical: 6, textAlign: "center", fontWeight: "900" },
  simulationHint: { color: COLORS.muted, fontSize: 9, lineHeight: 14 },
  simulationButton: { backgroundColor: "#EACB86", borderRadius: 10, padding: 13, alignItems: "center", minHeight: 44, justifyContent: "center" },
  simulationButtonText: { color: "#172519", fontSize: 10, fontWeight: "900", letterSpacing: 0.6 },
  rolloutPanel: { backgroundColor: "#0C241B", borderColor: "#456D4F", borderWidth: 1, borderRadius: 12, padding: 10, marginTop: 10 },
  rolloutTitle: { color: COLORS.gold, fontSize: 9, fontWeight: "900", letterSpacing: 0.8, marginBottom: 5 },
  primaryButton: { backgroundColor: COLORS.lime, padding: 16, borderRadius: 14, alignItems: "center", minHeight: 52, justifyContent: "center" },
  primaryButtonText: { color: "#172519", fontSize: 12, fontWeight: "900", letterSpacing: 0.8 },
  actionRow: { flexDirection: "row", gap: 9 },
  secondaryButton: { flex: 1, backgroundColor: COLORS.panel2, borderColor: COLORS.line, borderWidth: 1, padding: 13, borderRadius: 12, alignItems: "center", minHeight: 46, justifyContent: "center" },
  secondaryText: { color: COLORS.cream, fontSize: 11, fontWeight: "800" },
  passButton: { flex: 1, borderColor: "#8D7150", borderWidth: 1, padding: 12, borderRadius: 12, alignItems: "center", minHeight: 44, justifyContent: "center" },
  passText: { color: COLORS.gold, fontSize: 11, fontWeight: "800" },
  resetButton: { flex: 1, backgroundColor: "#2B2921", padding: 12, borderRadius: 12, alignItems: "center", minHeight: 44, justifyContent: "center" },
  resetButtonFull: { backgroundColor: "#2B2921", padding: 12, borderRadius: 12, alignItems: "center", minHeight: 44, justifyContent: "center" },
  buttonDisabled: { opacity: 0.4 },
  resetText: { color: COLORS.muted, fontSize: 11, fontWeight: "800" },
  analysisCard: { backgroundColor: COLORS.panel, borderColor: COLORS.line, borderWidth: 1, borderRadius: 18, padding: 15 },
  emptyAnalysis: { alignItems: "center", paddingVertical: 18 },
  spark: { color: COLORS.lime, fontSize: 27 },
  emptyTitle: { color: COLORS.cream, fontSize: 15, fontWeight: "900", marginTop: 6 },
  emptyBody: { color: COLORS.muted, fontSize: 11, textAlign: "center", lineHeight: 17, marginTop: 7, maxWidth: 260 },
  bestMove: { backgroundColor: "#1A3A2A", borderRadius: 14, padding: 14, flexDirection: "row", justifyContent: "space-between", alignItems: "center", borderWidth: 1, borderColor: "#507A42" },
  bestLabel: { color: COLORS.lime, fontSize: 9, fontWeight: "900", letterSpacing: 1.3 },
  bestTile: { color: COLORS.cream, fontSize: 28, fontWeight: "900", marginTop: 4 },
  bestSide: { alignItems: "flex-end" },
  bestSideLabel: { color: COLORS.muted, fontSize: 9, fontWeight: "800" },
  bestSideValue: { color: COLORS.gold, fontSize: 11, fontWeight: "900", marginTop: 5 },
  analysisNote: { color: COLORS.muted, fontSize: 10, marginVertical: 11 },
  candidateRow: { flexDirection: "row", alignItems: "center", paddingVertical: 9, borderTopWidth: 1, borderTopColor: COLORS.line, gap: 10 },
  rank: { width: 20, color: COLORS.gold, fontWeight: "900" },
  candidateName: { flex: 1, color: COLORS.cream, fontSize: 12, fontWeight: "800" },
  candidatePercent: { color: COLORS.muted, fontSize: 10 },
  historyCard: { backgroundColor: COLORS.panel, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: COLORS.line, gap: 8 },
  historyItem: { color: COLORS.muted, fontSize: 11, borderBottomColor: COLORS.line, borderBottomWidth: 1, paddingBottom: 7 },
  footer: { color: "#7F998A", textAlign: "center", fontSize: 9, letterSpacing: 0.5, marginTop: 2 },
});
