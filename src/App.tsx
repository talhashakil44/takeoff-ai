import { ExploreHost } from './explore/ExploreHost';
import { Fragment, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { diffProjects, type ActivityEvent } from './activity';
import { AiAssembliesDialog } from './components/AiAssembliesDialog';
import { AiSettingsDialog } from './components/AiSettingsDialog';
import { askConfirm, askText, askTextChoice, DialogHost, notify } from './components/Dialogs';
import { copyName, duplicateProjectData } from './duplicate';
import { Icon, type IconName } from './components/Icons';
import { Inspector, type InspectorTab } from './components/Inspector';
import { Menu, Popover } from './components/Popover';
import { RoomsDialog } from './components/RoomsDialog';
import { RoomFinishesDialog } from './components/RoomFinishesDialog';
import { QuickStartDialog } from './components/QuickStartDialog';
import { TypeLibraryDialog } from './components/TypeLibraryDialog';
import { SheetPickDialog, type SheetPick } from './components/SheetPickDialog';
import { LegendDialog, type LegendChoice } from './components/LegendDialog';
import { findLegendAreas, readLegendAsync, type LegendRow } from './fill/legend';
import { guessDivision } from './divisionGuess';
import { ProjectsPanel } from './components/ProjectsPanel';
import { ScalePicker } from './components/ScalePicker';
import { ShortcutsDialog } from './components/ShortcutsDialog';
import { TypeEditor } from './components/TypeEditor';
import { Viewer, type Tool } from './components/Viewer';
import { WallTakeoffDialog } from './components/WallTakeoffDialog';
import { exportWorkbook } from './exportExcel';
import { segmentsOf, segmentsOnce, wallModelFor } from './fill/sheetWalls';
import { canAskClaude, readSheetName } from './ai/sheetName';
import { describeAiError } from './ai/readLegend';
import { findPatternOn, findSimilar, pointInRing, type Pattern } from './fill/similar';
import { buildWallModel } from './fill/roomFill';
import { findRoomLabels } from './fill/rooms';
import type { Segment } from './fill/vectors';
import { matchSymbol, sampleSymbol, type SymbolSample } from './fill/symbols';
import { linesLike, traceLine } from './fill/trace';
import { checkScale, type ScaleCheck } from './scaleCheck';
import { sheetImage } from './sheetImage';
import { compareSheets } from './compareSheets';
import { pageTexts, type PageText } from './pageText';
import type { RevisionAccess } from './build/sources';
import { readTitleBlock, titleBlockBox } from './titleBlock';
import { middleOf } from './locate';
import { buildingOfDoc, buildingsOf, fileLabel, onBuilding, quantitySections, type QtyGrouping } from './buildings';
import { isHosted, saveFile } from './host';
import { hasAiKey } from './ai/claude';
import { RoomFinder } from './workers/rooms';
import { FollowBar, LinksBar, NOTE_COLOR, TagCard, kindColor, linkTitle } from './components/LinksPanel';
import { DrawingMap } from './components/DrawingMap';
import { ProjectMap } from './components/ProjectMap';
import { SpecView, type SpecTarget } from './components/SpecView';
import { FileManager } from './components/FileManager';
import { addendumNumber, mergeSections, readSpec } from './spec/parse';
import { isCombined, pageKinds, pagesOf, splitPdf } from './splitPdf';
import { ocrTitleBlock, pageOcr, tidySetNumbers } from './ocr';
import { withOcrText, type OcrTextOptions } from './ocrText';
import { buildProjectMap } from './spec/links';
import { hasSheet, keepSheet, renderSheet as renderSheetBitmap } from './sheetBitmaps';
import { get as idbGet, set as idbSet } from 'idb-keyval';
import { buildGraph, definitionsOf, type DrawingGraph, type Link, type Place } from './graph/graph';
import { entries, norm, type Entry } from './smart/index';
import { defaultTypes, newId, newProject, type SpecDoc, type Kind, type Measurement, type Project, type Pt, type Sheet, type TakeoffType, type Units } from './model';
import { openPdf, type PDFDocumentProxy, type PDFPageProxy } from './pdf';
import { measurementVars, primaryOf, primaryUnit, sheetRepeat, typeTotals, type TypeTotals } from './quantities';
import { clearStarterTypes, deleteProject, listProjects, type ProjectSummary, loadActivity, loadCurrentProject, deletePdf, loadPdf, loadProjectById, loadStarterTypes, persistStorage, saveActivity, savePdf, saveProject, saveStarterTypes, setStorageHooks, getSyncMark, setSyncMark } from './storage';
import { readProjectFiles, writeBackup, writeProjectFile } from './projectFile';
import { canUseServiceWorker, isInstalled, onLaunchFiles, promptInstall, registerServiceWorker } from './pwa';
import { polylineLength, ringArea } from './geometry';
import { scoringOn, setScoringOn } from './scoring';
import { desktopApi, folderLabel } from './desktop';
import { ConnectAiDialog } from './components/ConnectAiDialog';
import { ChatPanel } from './components/ChatPanel';
// Build It and its 3D viewer load only when opened.
const BuildView = lazy(() => import('./components/BuildView'));
import { runTool, toolList, TOOL_DEFS, type McpContext } from './mcp/tools';
import type { ModelView } from './scene3d/render';
import { renderRegion } from './mcp/render';
import { reviewText, takeOffWholeSet } from './automate/wholeSet';
import type { PullResult } from './folderSync';
import { FolderRouter } from './linkedFolders';
import { linesIn, onSheet, readNumber, readTitle, relativeBox, type Box } from './sheetNumbers';
import { SheetNumbersDialog, type SheetNumberRow } from './components/SheetNumbersDialog';
import { SymbolCountDialog, type SymbolChoice } from './components/SymbolCountDialog';
import { symbolBoxAt, visibleInk, type SymbolTally } from './fill/autoSymbols';
import { formatQty, lengthUnit, projectInUnits, toLength, typeInUnits, withUnitLabels } from './units';
import { sheetsOf } from './automate/sheets';
import { PALETTE, type SetAccess } from './automate/set';
import { layerNames } from './layers';
import type { Automation } from './automate/result';
import { automateSprinklers as sprinklerTakeoff } from './automate/sprinklers';
import { automateCeilings as ceilingTakeoff } from './automate/ceilings';
import { automateKeynotes as keynotesTakeoff } from './automate/keynotes';
import { automateRuns as runsTakeoff } from './automate/runs';
import { automateTrades as tradesTakeoff } from './automate/trades';
import { symbolTakeoff, symbolTallies as tallySymbols } from './automate/symbols';
import { issueOrder, reissued } from './reissue';
import { doorTakeoff, findDoorTagsIn } from './automate/doors';
import { automateWindows as windowTakeoff } from './automate/windows';
import { applyRooms } from './automate/rooms';
import { applyWalls, wallLegendFor } from './automate/walls';


/** OCR in the app: flattened sets only, and a set whose sheet takes over 90 s is left to its own text (opening never stalls). */
const APP_OCR: OcrTextOptions = { flattenedOnly: true, timeoutMs: 90_000 };

const UNDO_LIMIT = 200;

interface Toast {
  text: string;
  undo: boolean;
  /** A button other than Undo, e.g. "Restart" for an update. */
  action?: { label: string; run: () => void };
  /** Stay until dismissed. */
  sticky?: boolean;
  /** For Undo: the history count the change left. After another change, undo or redo, Undo would undo something else. */
  after?: number;
}

const TOOLS: { id: Tool; label: string; icon: IconName; key: string; help: string }[] = [
  { id: 'select', label: 'Select', icon: 'select', key: 'V', help: 'Select, move around and delete takeoffs' },
  { id: 'box', label: 'Box select', icon: 'marquee', key: 'B', help: 'Drag a box over several takeoffs to select them, then Delete' },
  { id: 'measure', label: 'Measure', icon: 'measure', key: 'M', help: 'Measure with the chosen takeoff type' },
  { id: 'fill', label: 'Fill', icon: 'fill', key: 'R', help: 'Click inside a room to take off its area' },
  { id: 'trace', label: 'Trace', icon: 'linear', key: 'T', help: 'Click a drawn line to measure the whole run' },
  { id: 'symbol', label: 'Symbols', icon: 'count', key: 'S', help: 'Drag a box around one symbol to count every copy on the sheet' },
  { id: 'cutout', label: 'Cutout', icon: 'cutout', key: 'C', help: 'Cut a hole out of the selected area' },
];

/** A project from the undo or redo stack, with the types shown or hidden as they are now (that is a view, not an edit). */
function keepVisibility(target: Project, now: Project): Project {
  const hidden = new Map(now.types.map((t) => [t.id, t.hidden]));
  if (!target.types.some((t) => hidden.has(t.id) && !!hidden.get(t.id) !== !!t.hidden)) return target;
  return { ...target, types: target.types.map((t) => (hidden.has(t.id) ? { ...t, hidden: hidden.get(t.id) || undefined } : t)) };
}

/** The window answers MCP tool calls once, even when React runs its effects twice (development). */
let mcpWired = false;

/** Sample downloads that weren't there this session (not published yet): open their 3D copy instead. */
const MISSING_SAMPLES = new Set<string>();
/** Bump when the drawing graph's reading changes, so graphs kept on this computer are read again. */
const GRAPH_VERSION = 1;
const hashKey = (k: string) => {
  let h = 5381;
  for (let i = 0; i < k.length; i++) h = ((h << 5) + h + k.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36) + k.length.toString(36);
};

export function App() {
  const [project, setProject] = useState<Project | null>(null);
  const projectRef = useRef<Project | null>(null);
  /** Writes the activity log still waiting (set below, used before switching projects). */
  const flushActivityRef = useRef<() => Promise<void>>(async () => undefined);
  const past = useRef<Project[]>([]);
  const future = useRef<Project[]>([]);
  const lastCommit = useRef<{ key: string; at: number; batch: string } | null>(null);
  const [, setHistoryTick] = useState(0);
  /** Counts commits, undos and redos: a toast's Undo belongs to the count it was shown at. */
  const historyRev = useRef(0);
  const [activity, setActivity] = useState<ActivityEvent[]>([]);
  const activityRef = useRef<ActivityEvent[]>([]);

  const [pdfs, setPdfsState] = useState<Map<string, PDFDocumentProxy>>(new Map());
  /** The open drawings, current even in callbacks made before a later upload (toast buttons). */
  const pdfsRef = useRef(pdfs);
  const setPdfs = useCallback((next: Map<string, PDFDocumentProxy> | ((m: Map<string, PDFDocumentProxy>) => Map<string, PDFDocumentProxy>)) => {
    setPdfsState((cur) => {
      const value = typeof next === 'function' ? next(cur) : next;
      pdfsRef.current = value;
      return value;
    });
  }, []);
  const [sheetId, setSheetId] = useState<string | null>(null);
  const [page, setPage] = useState<PDFPageProxy | null>(null);
  const [activeTypeId, setActiveTypeId] = useState<string | null>(null);
  /** Types taken off together with the active one (⌘- or Shift-clicked, measured the same way). */
  const [partnerTypeIds, setPartnerTypeIds] = useState<string[]>([]);
  // A different active type (picked, made, deleted, another project) starts on its own.
  useEffect(() => setPartnerTypeIds([]), [activeTypeId]);
  const [editingTypeId, setEditingTypeId] = useState<string | null>(null);
  /** The type as it was when its editor opened, so Cancel can put it back. */
  const editSnapshot = useRef<{ id: string; json: string } | null>(null);
  useEffect(() => {
    const t = editingTypeId ? projectRef.current?.types.find((x) => x.id === editingTypeId) : null;
    editSnapshot.current = t ? { id: t.id, json: JSON.stringify(t) } : null;
  }, [editingTypeId]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  /** Drawing files folded shut in the sheet list. */
  // The side panels can be folded away for more drawing; remembered on this computer.
  const [folded, setFolded] = useState<{ left: boolean; right: boolean }>(() => {
    try {
      const v = JSON.parse(localStorage.getItem('takeoff-ai:folded-panes') ?? '{}') as { left?: unknown; right?: unknown };
      return { left: v.left === true, right: v.right === true };
    } catch {
      return { left: false, right: false };
    }
  });
  const togglePane = (side: 'left' | 'right') =>
    setFolded((f) => {
      const next = { ...f, [side]: !f[side] };
      try {
        localStorage.setItem('takeoff-ai:folded-panes', JSON.stringify(next));
      } catch {
        // Storage blocked: folding still works for this visit.
      }
      return next;
    });
  const [collapsedDocs, setCollapsedDocs] = useState<Set<string>>(new Set());
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
  /** The "Move to group" menu open for a type, anchored to its button. */
  const [moveMenu, setMoveMenu] = useState<{ typeId: string; anchor: { current: HTMLElement | null } } | null>(null);
  /** A type being dragged onto a group, and the group it is over ('' for no group). */
  const dragType = useRef<string | null>(null);
  const [dropOn, setDropOn] = useState<string | null>(null);
  /** Takeoffs picked together (Box select), on the open sheet. */
  const [multiIds, setMultiIds] = useState<string[]>([]);
  /** Takeoffs to pick once the sheet they are on has opened (a type clicked in the takeoff list). */
  const pickOnOpen = useRef<string[] | null>(null);
  // A selection belongs to its sheet.
  useEffect(() => {
    setMultiIds(pickOnOpen.current ?? []);
    pickOnOpen.current = null;
  }, [sheetId]);
  /** The type picked on the left, its takeoffs shown on the drawing and in the takeoff list (view only). */
  const [litTypeId, setLitTypeId] = useState<string | null>(null);
  const [focus, setFocus] = useState<{ id?: string; box?: [number, number, number, number]; n: number } | null>(null);
  /** Text runs per drawing page, read once for the sheet search. */
  const textCache = useRef(new Map<string, PageText[]>());
  const [textHits, setTextHits] = useState<{ q: string; hits: Map<string, PageText[]> } | null>(null);
  const hitTurn = useRef(0);
  const [comparison, setComparison] = useState<{ url: string; blob: Blob; name: string } | null>(null);
  const [tool, setTool] = useState<Tool>('select');
  /** The last whole-set run's report (review and RFIs), shown in a dialog. */
  const [wholeSetReport, setWholeSetReport] = useState<{ text: string; rfis: string } | null>(null);

  const [busy, setBusy] = useState<string | null>(null);
  /** Linked drawings: the set read into a graph of what points at what, its links clickable on every sheet. */
  const [linksOn, setLinksOn] = useState(false);
  const [graphState, setGraphState] = useState<{ graph: DrawingGraph; key: string } | null>(null);
  const graphRef = useRef<{ graph: DrawingGraph; key: string } | null>(null);
  const graphBuilding = useRef(false);
  /** The last link followed: where it went, and which of its places is shown. */
  const [trail, setTrail] = useState<{ label: string; to: Place[]; i: number; entry?: Entry; detail?: string } | null>(null);
  const [cardEntry, setCardEntry] = useState<Entry | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  /** The workspace shown: the drawings, the specification, or the map tying them together. */
  const [view, setView] = useState<'drawings' | 'specs' | 'map' | 'build'>('drawings');
  const [specTarget, setSpecTarget] = useState<SpecTarget | null>(null);
  const [specReading, setSpecReading] = useState<{ name: string; page: number; of: number } | null>(null);
  const [mapFocus, setMapFocus] = useState<{ id: string; n: number } | null>(null);
  const specPdfs = useRef(new Map<string, Promise<PDFDocumentProxy | null>>());
  const specInput = useRef<HTMLInputElement>(null);
  const [filesOpen, setFilesOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [flash, setFlash] = useState<{ sheetId: string; box: Box; n: number } | null>(null);
  /** Where you were before each link followed (Back), and where Back came from (Forward). */
  const navBack = useRef<{ sheetId: string; box: Box }[]>([]);
  const navFwd = useRef<{ sheetId: string; box: Box }[]>([]);
  const navHere = useRef<{ sheetId: string; box: Box } | null>(null);
  const [, setNavTick] = useState(0);
  const [toast, setToastState] = useState<Toast | null>(null);
  /** The latest chooseTool, for the keyboard handler. */
  const chooseToolRef = useRef<(id: Tool) => void>(() => {});
  // A toast's Undo belongs to the change just made, the latest in the history.
  const setToast = useCallback((t: Toast | null) => setToastState(t?.undo ? { ...t, after: historyRev.current } : t), []);
  const [sheetFilter, setSheetFilter] = useState('');
  const [aiDialog, setAiDialog] = useState<'assemblies' | 'settings' | 'walls' | 'rooms' | 'finishes' | 'shortcuts' | 'help' | 'library' | 'legend' | 'connect' | null>(null);
  /** Reading a legend: the next box dragged is the legend; then its rows, for the dialog. */
  const [legendPick, setLegendPick] = useState(false);
  /** Results of a search on every sheet, waiting for the user to keep or leave out each sheet. */
  const [sheetPick, setSheetPick] = useState<{ title: string; intro: string; rows: SheetPick[]; onAdd: (ids: string[]) => void } | null>(null);
  const legendPickRef = useRef(false);
  useEffect(() => {
    legendPickRef.current = legendPick;
  }, [legendPick]);
  const [legend, setLegend] = useState<{ sheetId: string; rows: LegendRow[] } | null>(null);
  /** Numbering sheets: the next box dragged marks where the number (or title) is in the title block. */
  const [numberPick, setNumberPick] = useState<'number' | 'title' | null>(null);
  const numberPickRef = useRef(numberPick);
  numberPickRef.current = numberPick;
  /** The marked spots, as fractions of the sheet, read on every sheet. */
  const numberBoxes = useRef<{ number?: Box; title?: Box }>({});
  const [sheetNumbers, setSheetNumbers] = useState<{ rows: SheetNumberRow[]; hasTitle: boolean } | null>(null);
  /** Count symbols: the counts found across the set, shown before they are added. */
  const [symbolTallies, setSymbolTallies] = useState<SymbolTally[] | null>(null);
  /** Count symbols: the next click on a symbol counts it on every sheet. */
  const [symbolPick, setSymbolPick] = useState(false);
  useEffect(() => {
    if (tool !== 'symbol') {
      setLegendPick(false);
      setSymbolPick(false);
    }
  }, [tool]);
  const [popover, setPopover] = useState<'scale' | 'more' | 'automate' | 'projects' | 'copy' | 'export' | 'newtype' | null>(null);
  const [tab, setTab] = useState<InspectorTab>('quantities');
  const [persisted, setPersisted] = useState(false);
  /** Desktop app: the shared projects folder (iCloud Drive), and its sync. */
  const [syncFolder, setSyncFolder] = useState<string | null>(null);
  const folderSync = useRef<FolderRouter | null>(null);
  /** Projects opened from another folder (shared or local), by id: that folder, to say so. */
  const [linkedFolders, setLinkedFolders] = useState<Map<string, string>>(new Map());
  /** MCP: the app as the AI's tools see it (set each render), and the calls waiting their turn. */
  const mcpCtxRef = useRef<McpContext | null>(null);
  const [exploreOpen, setExploreOpen] = useState(false);
  const mcpQueue = useRef<Promise<unknown>>(Promise.resolve());
  /** Desktop app with no projects folder yet (or one that went missing): the setup screen. */
  const [folderSetup, setFolderSetup] = useState<{ suggested: string; iCloud: boolean; missing: string | null } | null>(null);
  /** Saves the open project and writes every waiting change to the projects folder. */
  const flushAllRef = useRef<() => Promise<void>>(async () => undefined);
  /** From now on, keeps projects in `folder` too: each save is sent there, each delete trashed there. */
  function startFolderSync(folder: string) {
    const sync = new FolderRouter(desktopApi!, { listProjects, loadProjectById, saveProject, loadActivity, saveActivity, loadPdf, savePdf, getSyncMark, setSyncMark }, desktopApi!.linked ?? null);
    folderSync.current = sync;
    void sync.refresh().then((list) => setLinkedFolders(new Map(list.map((e) => [e.id, e.root])))).catch(() => undefined);
    setSyncFolder(folder);
    setStorageHooks({ saved: (id) => sync.pushSoon(id), deleted: (id) => void sync.remove(id) });
  }
  const projectFileInput = useRef<HTMLInputElement>(null);
  const projectsButton = useRef<HTMLButtonElement>(null);
  /** Fill closes wall openings up to this width (metres); wider ones count as open. */
  const [maxOpening, setMaxOpening] = useState(3);
  const fileInput = useRef<HTMLInputElement>(null);
  const scaleButton = useRef<HTMLButtonElement>(null);
  const moreButton = useRef<HTMLButtonElement>(null);
  const exportButton = useRef<HTMLButtonElement>(null);
  const newTypeButton = useRef<HTMLButtonElement>(null);
  const automateButton = useRef<HTMLButtonElement>(null);

  // Load the saved project, its PDFs and its activity log.
  /** Opens a project: its drawings, its history, a fresh undo stack. */
  const openProjectState = useCallback(async (opening: Project) => {
    // The last project's activity, still waiting to be written, goes first.
    await flushActivityRef.current();
    // Item units from the other system (a type made in an imperial project showing "ft" in a
    // metric one) are relabelled to the project's units; quantities don't change.
    const p = withUnitLabels(opening);
    const opened = new Map<string, PDFDocumentProxy>();
    for (const doc of p.docs) {
      const data = await loadPdf(doc.id);
      // Pages with no text of their own (lettering drawn as linework) are read by OCR when a tool first reads them.
      if (data) opened.set(doc.id, withOcrText(await openPdf(data), pageOcr, APP_OCR));
    }
    const log = p.id ? await loadActivity(p.id) : [];
    past.current = [];
    future.current = [];
    lastCommit.current = null;
    // A new history: no toast from the last project can undo anything here.
    historyRev.current++;
    activityRef.current = log;
    setActivity(log);
    setPdfs(opened);
    projectRef.current = p;
    setProject(p);
    setSheetId(p.sheets[0]?.id ?? null);
    setActiveTypeId(null);
    setLitTypeId(null);
    setEditingTypeId(null);
    setSelectedId(null);
    setTool('select');
  }, []);

  useEffect(() => {
    (async () => {
      // Desktop app: bring in what changed on the other computer before opening anything.
      const folder = desktopApi ? await desktopApi.getFolder().catch(() => null) : null;
      if (folder) {
        startFolderSync(folder);
        await folderSync.current!.pull().catch(() => undefined);
      }
      const saved = (await loadCurrentProject()) ?? newProject('metric');
      await openProjectState(saved.id ? saved : { ...saved, id: newId() });
      setPersisted(await persistStorage());
      // Desktop app: projects live in a folder on disk, so one has to be chosen first.
      if (desktopApi && !folder) {
        const [suggested, missing] = await Promise.all([desktopApi.getDefaultFolder(), desktopApi.getMissingFolder()]);
        setFolderSetup({ suggested: suggested.path, iCloud: suggested.iCloud, missing });
      }
      // The window waits for the last changes to reach the projects folder before closing.
      desktopApi?.onFlush(() => flushAllRef.current());
      // AI apps drive the app through its MCP server: calls run here, one at a time.
      if (desktopApi?.mcp && !mcpWired) {
        mcpWired = true;
        desktopApi.mcp.onCall((name, args) => {
          const title = TOOL_DEFS.find((t) => t.name === name)?.title ?? name;
          const run = async () => {
            setBusy(`AI: ${title}…`);
            try {
              if (!mcpCtxRef.current) return { content: [{ type: 'text', text: 'Takeoff AI is still opening. Try again in a moment.' }], isError: true };
              return await runTool(mcpCtxRef.current, name, args);
            } finally {
              setBusy(null);
            }
          };
          const next = mcpQueue.current.then(run, run);
          mcpQueue.current = next.catch(() => undefined);
          return next;
        });
        desktopApi.mcp.register(toolList());
      }
    })();
    registerServiceWorker((apply) =>
      setToast({ text: 'A new version of Takeoff AI is ready', undo: false, sticky: true, action: { label: 'Restart', run: apply } }),
    );
  }, [openProjectState]);

  // Files the installed app was opened with from Finder.
  const launchHandler = useRef<(files: File[]) => void>(() => {});
  useEffect(() => onLaunchFiles((files) => launchHandler.current(files)), []);

  // Autosave (not the in-progress view of a whole-set run: it is saved once, when it is done).
  const previewing = useRef(false);
  useEffect(() => {
    if (!project || previewing.current) return;
    const t = window.setTimeout(() => void saveProject(project), 400);
    return () => window.clearTimeout(t);
  }, [project]);

  const sheet = project?.sheets.find((s) => s.id === sheetId) ?? null;
  const graphKey = project ? project.sheets.filter((s) => !s.superseded).map((s) => s.id).join(',') : '';
  // The last reading, while a newer one (drawings added) is under way.
  const graph = graphState ? graphState.graph : null;
  const graphDict = useMemo(() => (graph ? entries(graph.index) : new Map<string, Entry>()), [graph]);
  const graphByKey = useMemo(() => new Map([...graphDict.values()].map((e) => [e.key, e] as const)), [graphDict]);
  const defsOf = useCallback((e: Entry) => (graph ? definitionsOf(e, graph) : []), [graph]);
  const sheetLinks = linksOn && graph && sheet ? (graph.links[sheet.id] ?? []) : [];
  // The spec tied to the drawings: built when the spec or the map is looked at.
  const specBooks = useMemo(() => (project?.specs ?? []).flatMap((d) => (d.book ? [d.book] : [])), [project?.specs]);
  const buildSections = useMemo(() => mergeSections(specBooks), [specBooks]);
  // Text for Build It: a spec page's (its time requirements), a sheet's (its title block).
  const specTextOf = useCallback(async (docId: string, page: number) => {
    const pdf = await specPdfOf(docId);
    if (!pdf) return '';
    return (await pageTexts(await pdf.getPage(page)).catch(() => [])).map((t) => t.str).join(' ');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // A region of a sheet as an image, with its takeoffs drawn (Build It's drawing blow-ups).
  const renderSheetRegion = useCallback(async (sheetId: string, box: [number, number, number, number], scale: number) => {
    const sh = projectRef.current?.sheets.find((x) => x.id === sheetId);
    const pdf = sh ? pdfsRef.current.get(sh.docId) : undefined;
    if (!sh || !pdf) throw new Error('The drawing is not on this computer.');
    return renderRegion(await pdf.getPage(sh.page), sh, projectRef.current!, box, scale, true);
  }, []);
  const buildSheetLines = useCallback(async (sheetId: string) => {
    const sh = projectRef.current?.sheets.find(s => s.id === sheetId);
    const pdf = sh ? pdfsRef.current.get(sh.docId) : undefined;
    if (!sh || !pdf) return [];
    return segmentsOf(await pdf.getPage(sh.page));
  }, []);
  // Addendum files kept with the specifications re-issue drawing sheets (Lodge's Addendum 5
  // carries the structural set re-issued): Build It reads those pages too.
  const buildRevisions = useMemo<RevisionAccess>(
    () => ({
      pages: async (docId) => (await specPdfOf(docId))?.numPages ?? 0,
      size: async (docId, page) => {
        const pdf = await specPdfOf(docId);
        if (!pdf) return null;
        const vp = (await pdf.getPage(page)).getViewport({ scale: 1 });
        return { width: vp.width, height: vp.height };
      },
      text: async (docId, page) => {
        const pdf = await specPdfOf(docId);
        return pdf ? pageTexts(await pdf.getPage(page)).catch(() => []) : [];
      },
      lines: async (docId, page) => {
        const pdf = await specPdfOf(docId);
        return pdf ? segmentsOf(await pdf.getPage(page)) : [];
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const sheetTextOf = useCallback(async (sheetId: string) => {
    const sh = projectRef.current?.sheets.find((x) => x.id === sheetId);
    const pdf = sh ? pdfsRef.current.get(sh.docId) : undefined;
    if (!sh || !pdf) return [];
    return pageTexts(await pdf.getPage(sh.page)).catch(() => []);
  }, []);
  // The spec and the map use the drawings' graph; Build It doesn't, so opening it doesn't read
  // the whole set into one (that held the window up for half a minute on a big set).
  const linkedView = view === 'specs' || view === 'map';
  const projectMap = useMemo(
    () => (linkedView && project && (specBooks.length || graph) ? buildProjectMap(graph, specBooks, project.sheets, graph?.specRefs ?? [], project.docs) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [linkedView, graph, specBooks, project?.sheets],
  );
  if (import.meta.env.DEV) (window as unknown as { __pmap: unknown; __graph: unknown }).__pmap = projectMap;
  if (import.meta.env.DEV) (window as unknown as { __pmap: unknown; __graph: unknown }).__graph = graph;
  const sheetByNumber = useMemo(() => new Map((project?.sheets ?? []).filter((s) => !s.superseded && /\d/.test(s.name)).map((s) => [norm(s.name), s])), [project?.sheets]);
  // The spec or the map open: the drawings are read into their graph for it (again when drawings come or go).
  useEffect(() => {
    if (linkedView && graphKey && !graphBuilding.current && graphRef.current?.key !== graphKey) void openLinks();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, graphKey]);
  // A sample opens with its links on (they're the point of it), read in the background.
  const sampleLinked = useRef<string | null>(null);
  useEffect(() => {
    const p = projectRef.current;
    if (!p?.sample || view !== 'drawings' || !graphKey || !page || sampleLinked.current === p.id) return;
    // After the first sheet is up, so the reading doesn't hold it back.
    const timer = window.setTimeout(() => {
      sampleLinked.current = p.id ?? null;
      void openLinks(false, true);
    }, 1500);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, graphKey, project?.id, page]);
  // Drawings added or removed while links are on: read the set again.
  useEffect(() => {
    if (linksOn && !graphBuilding.current && graphRef.current?.key !== graphKey && graphKey) void openLinks();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [graphKey]);

  // A sheet with almost no linework is a scanned image: the automatic tools can't read it.
  const [scanned, setScanned] = useState<{ sheetId: string; dismissed: boolean } | null>(null);
  useEffect(() => {
    if (!page || !sheet) return;
    let live = true;
    const id = sheet.id;
    // Text first, which is cheap: a sheet with text is not a scan.
    void pageTexts(page)
      .then(async (texts) => (texts.length > 5 ? Infinity : (await segmentsOf(page)).length))
      .then((n) => {
        if (live) setScanned((cur) => (n < 30 ? (cur?.sheetId === id ? cur : { sheetId: id, dismissed: false }) : null));
      })
      .catch(() => {});
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, sheet?.id]);

  // The scale picker checks the sheet's scale against its dimension strings, once per sheet.
  const [scaleCheck, setScaleCheck] = useState<{ sheetId: string; result: ScaleCheck | null } | null>(null);
  // It also runs on its own, shortly after a sheet with a scale read from its title block
  // opens, so a scale its dimensions confirm stops asking to be checked.
  useEffect(() => {
    if (!page || !sheet || scaleCheck?.sheetId === sheet.id) return;
    if (popover !== 'scale' && sheet.scaleSource !== 'detected') return;
    let live = true;
    const units: Units = sheet.scaleLabel ? (/^\s*1\s*:/.test(sheet.scaleLabel) ? 'metric' : 'imperial') : project!.units;
    const wait = popover === 'scale' ? Promise.resolve() : new Promise((r) => setTimeout(r, 800));
    void wait
      .then(() => (live ? Promise.all([pageTexts(page), segmentsOf(page)]) : Promise.reject(new Error('moved on'))))
      .then(([texts, segs]) => {
        if (!live) return;
        const result = checkScale(texts, segs, units);
        setScaleCheck({ sheetId: sheet.id, result });
        // A scale read from the title block that the dimensions confirm needs no checking.
        if (result && result.agree >= 5 && sheet.scaleSource === 'detected' && sheet.scaleHints?.includes(sheet.scaleLabel ?? '') && sheet.metersPerPoint && Math.abs(result.metersPerPoint / sheet.metersPerPoint - 1) < 0.02) {
          // Not a user change: kept out of undo and history.
          const prev = projectRef.current;
          if (prev) {
            const next = { ...prev, sheets: prev.sheets.map((x) =>
              // Only if the scale is still the one that was checked (not recalibrated meanwhile).
              x.id === sheet.id && x.scaleSource === 'detected' && x.metersPerPoint === sheet.metersPerPoint ? { ...x, scaleSource: 'verified' as const } : x,
            ) };
            projectRef.current = next;
            setProject(next);
          }
        }
      })
      .catch(() => live && setScaleCheck({ sheetId: sheet.id, result: null }));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [popover, page, sheet?.id]);

  // Load the current sheet's page.
  useEffect(() => {
    let cancelled = false;
    setPage(null);
    if (!sheet) return;
    const doc = pdfs.get(sheet.docId);
    if (!doc) return;
    doc.getPage(sheet.page).then((p) => {
      if (!cancelled) setPage(p);
    });
    return () => {
      cancelled = true;
    };
  }, [sheet?.id, sheet?.docId, sheet?.page, pdfs]);

  // Once the sheet is up, the next sheets in the list are rendered ahead, one at a time while
  // the computer is idle, so paging through a set doesn't wait on each sheet.
  useEffect(() => {
    if (!page || !sheet || !project || view !== 'drawings') return;
    const live = project.sheets.filter((s) => !s.superseded);
    const at = live.findIndex((s) => s.id === sheet.id);
    const ahead = [live[at + 1], live[at + 2], live[at - 1]].filter((s): s is Sheet => !!s);
    let gone = false;
    let task: { cancel(): void } | null = null;
    const timer = window.setTimeout(async () => {
      for (const s of ahead) {
        if (gone) return;
        const doc = pdfsRef.current.get(s.docId);
        if (!doc || (await hasSheet(s.docId, s.page))) continue;
        const pg = await doc.getPage(s.page).catch(() => null);
        if (!pg || gone) return;
        const r = renderSheetBitmap(pg, s.width, s.height);
        task = r.task;
        const ok = await r.task.promise.then(() => true, () => false);
        if (!ok || gone) return;
        keepSheet(s.docId, s.page, r.canvas);
      }
    }, 1200);
    return () => {
      gone = true;
      window.clearTimeout(timer);
      task?.cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, view]);

  useEffect(() => {
    if (!toast || toast.sticky) return;
    // Long enough to read: longer messages stay up longer.
    const t = window.setTimeout(() => setToast(null), Math.min(14000, Math.max(6000, toast.text.length * 60)));
    return () => window.clearTimeout(t);
  }, [toast]);

  // The sheet search also finds text drawn on the sheets: room names, tags, notes.
  const sheetList = project?.sheets;
  useEffect(() => {
    const q = sheetFilter.trim().toLowerCase();
    if (q.length < 2 || !sheetList) {
      setTextHits(null);
      return;
    }
    let stop = false;
    const t = window.setTimeout(async () => {
      const hits = new Map<string, PageText[]>();
      for (const s of sheetList) {
        if (stop) return;
        const key = `${s.docId}:${s.page}`;
        let texts = textCache.current.get(key);
        if (!texts) {
          // A drawing not loaded yet is searched when it is (the effect reruns on pdfs).
          const pg = await pdfsRef.current
            .get(s.docId)
            ?.getPage(s.page)
            .catch(() => null);
          if (!pg) continue;
          texts = await pageTexts(pg).catch(() => []);
          textCache.current.set(key, texts);
        }
        const found = texts.filter((x) => x.str.toLowerCase().includes(q));
        if (found.length) hits.set(s.id, found);
      }
      if (!stop) setTextHits({ q, hits });
    }, 250);
    return () => {
      stop = true;
      window.clearTimeout(t);
    };
  }, [sheetFilter, sheetList, pdfs]);

  const totals = useMemo(() => (project ? typeTotals(project) : []), [project]);
  type TypeView = 'folders' | 'division' | 'building';
  const [typeView, setTypeView] = useState<TypeView>(() => {
    try {
      const v = localStorage.getItem('typeView');
      return v === 'division' || v === 'building' ? v : 'folders';
    } catch {
      return 'folders';
    }
  });
  const chooseTypeView = (v: TypeView) => {
    setTypeView(v);
    try {
      localStorage.setItem('typeView', v);
    } catch {
      // Remembering the choice is a convenience only.
    }
  };
  const [qtyGrouping, setQtyGrouping] = useState<QtyGrouping>(() => {
    try {
      return (localStorage.getItem('qtyGrouping') as QtyGrouping) || 'type';
    } catch {
      return 'type';
    }
  });
  const chooseGrouping = (g: QtyGrouping) => {
    setQtyGrouping(g);
    try {
      localStorage.setItem('qtyGrouping', g);
    } catch {
      // Remembering the choice is a convenience only.
    }
  };
  // Each building's own quantities, for the type list shown by building.
  const buildingTotals = useMemo(
    () => (project && typeView === 'building' ? buildingsOf(project).map((building) => ({ building, totals: typeTotals(onBuilding(project, building)) })) : []),
    [project, typeView],
  );
  const qtySections = useMemo(() => (project && qtyGrouping !== 'type' ? quantitySections(project, qtyGrouping) : []), [project, qtyGrouping]);
  const sheetTotals = useMemo(
    () => (project && sheetId ? typeTotals({ ...project, measurements: project.measurements.filter((m) => m.sheetId === sheetId) }) : []),
    [project, sheetId],
  );

  // Where each takeoff is: the room it sits in, read from the sheet's room tags. Worked out in
  // the background, sheet by sheet, and kept until the takeoff moves.
  const [rooms, setRooms] = useState<Map<string, string | null>>(new Map());
  const roomsRef = useRef(rooms);
  roomsRef.current = rooms;
  const roomFinder = useRef<RoomFinder | null>(null);
  const placeKey = (m: Measurement) => `${m.id}:${m.points.length}:${m.points[0]?.[0]},${m.points[0]?.[1]}`;
  useEffect(() => {
    if (!project) return;
    let stop = false;
    const t = window.setTimeout(async () => {
      roomFinder.current ??= new RoomFinder();
      const todo = new Map<string, Measurement[]>();
      for (const m of project.measurements) {
        if (roomsRef.current.has(placeKey(m))) continue;
        const list = todo.get(m.sheetId);
        if (list) list.push(m);
        else todo.set(m.sheetId, [m]);
      }
      // The open sheet first: its takeoffs are the ones on screen.
      const order = [...todo.keys()].sort((a, b) => Number(b === sheetIdRef.current) - Number(a === sheetIdRef.current));
      for (const sid of order) {
        const ms = todo.get(sid)!;
        if (stop) return;
        const s = project.sheets.find((x) => x.id === sid);
        if (!s || !pdfsRef.current.get(s.docId)) continue;
        const key = `${s.docId}:${s.page}:${s.metersPerPoint ?? ''}`;
        const types = new Map(project.types.map((x) => [x.id, x]));
        // The walls are found in the rooms worker, off the main thread (seconds on a busy trade plan).
        const names = await roomFinder.current
          .locate(
            key,
            async () => {
              const pg = await pdfsRef.current.get(s.docId)!.getPage(s.page);
              const [segs, texts] = await Promise.all([segmentsOnce(pg), sheetTexts(s)]);
              return { texts, segs, mpp: s.metersPerPoint };
            },
            ms.map((m) => (m.points.length ? middleOf(m.points, types.get(m.typeId)?.kind === 'area') : null)),
          )
          .catch(() => null);
        if (!names || stop) continue;
        const found = new Map(roomsRef.current);
        ms.forEach((m, i) => found.set(placeKey(m), names[i] ?? null));
        if (!stop) setRooms(found);
        await new Promise((r) => setTimeout(r, 0));
      }
    }, 800);
    return () => {
      stop = true;
      window.clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project?.measurements, project?.sheets, pdfs]);
  const roomOf = useCallback((m: Measurement) => rooms.get(placeKey(m)) ?? null, [rooms]);

  /** Where a type's takeoffs are: each sheet with its share, for the Quantities card. */
  const whereOf = useCallback(
    (typeId: string) => {
      if (!project) return [];
      const type = project.types.find((t) => t.id === typeId);
      if (!type) return [];
      const out = new Map<string, { sheetId: string; name: string; n: number; qty: number }>();
      for (const m of project.measurements) {
        if (m.typeId !== typeId) continue;
        const s = project.sheets.find((x) => x.id === m.sheetId);
        if (!s) continue;
        const v = measurementVars(m, type, s, project.units);
        const e = out.get(s.id) ?? out.set(s.id, { sheetId: s.id, name: s.name, n: 0, qty: 0 }).get(s.id)!;
        e.n++;
        if (v) e.qty += primaryOf(type.kind, v) * sheetRepeat(s);
      }
      const unit = primaryUnit(type.kind, project.units);
      const order = new Map(project.sheets.map((s, i) => [s.id, i]));
      return [...out.values()].sort((a, b) => (order.get(a.sheetId) ?? 0) - (order.get(b.sheetId) ?? 0)).map((e) => ({ ...e, unit }));
    },
    [project],
  );

  /** Goes to a sheet and frames every takeoff of a type on it. */
  const showTypeOn = (typeId: string, sid: string) => {
    if (!project) return;
    const pts = project.measurements.filter((m) => m.typeId === typeId && m.sheetId === sid).flatMap((m) => m.points);
    if (sid !== sheetId) setSheetId(sid);
    setSelectedId(null);
    if (!pts.length) return;
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    setFocus((f) => ({ box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], n: (f?.n ?? 0) + 1 }));
  };

  /** Picks every takeoff of a type on a sheet and frames them, or clears them when they are already picked. */
  const pickType = (typeId: string, sid: string) => {
    if (!project) return;
    const ids = project.measurements.filter((m) => m.typeId === typeId && m.sheetId === sid).map((m) => m.id);
    setLitTypeId(null);
    if (sid === sheetId && ids.length === multiIds.length && ids.every((id) => multiIds.includes(id))) {
      setMultiIds([]);
      return;
    }
    if (sid !== sheetId) pickOnOpen.current = ids;
    else setMultiIds(ids);
    showTypeOn(typeId, sid);
  };

  /**
   * The activity log is written a moment after the last change, not on every one: on a big
   * project it is thousands of events, and writing it each keystroke made editing lag.
   */
  const pendingActivity = useRef<{ id: string; events: ActivityEvent[]; timer: number } | null>(null);
  const flushActivity = useCallback(async () => {
    const p = pendingActivity.current;
    if (!p) return;
    pendingActivity.current = null;
    window.clearTimeout(p.timer);
    await saveActivity(p.id, p.events);
  }, []);
  flushActivityRef.current = flushActivity;
  const saveActivitySoon = (id: string, events: ActivityEvent[]) => {
    const p = pendingActivity.current;
    if (p && p.id !== id) void flushActivity();
    else if (p) window.clearTimeout(p.timer);
    pendingActivity.current = { id, events, timer: window.setTimeout(() => void flushActivity(), 1200) };
  };

  const record = useCallback((events: ActivityEvent[], replaceBatch?: string) => {
    if (!events.length && !replaceBatch) return;
    const kept = replaceBatch ? activityRef.current.filter((e) => e.batch !== replaceBatch) : activityRef.current;
    const all = [...kept, ...events];
    activityRef.current = all;
    setActivity(all);
    const id = projectRef.current?.id;
    if (id) saveActivitySoon(id, all);
  }, []);

  /**
   * Applies a change: keeps it for undo and records what changed in the activity log.
   * Changes with the same `key` in quick succession (typing in a field) count as one.
   */
  const commit = useCallback(
    (fn: (p: Project) => Project, source: string, key?: string) => {
      const prev = projectRef.current;
      if (!prev) return;
      const next = fn(prev);
      if (next === prev) return;
      const now = Date.now();
      const last = lastCommit.current;
      if (key && last && last.key === key && now - last.at < 4000 && past.current.length) {
        const base = past.current[past.current.length - 1];
        const events = diffProjects(base, next, source).map((e) => ({ ...e, batch: last.batch }));
        record(events, last.batch);
        lastCommit.current = { key, at: now, batch: last.batch };
      } else {
        past.current.push(prev);
        if (past.current.length > UNDO_LIMIT) past.current.shift();
        const events = diffProjects(prev, next, source);
        record(events);
        lastCommit.current = key ? { key, at: now, batch: events[0]?.batch ?? newId() } : null;
      }
      future.current = [];
      projectRef.current = next;
      setProject(next);
      historyRev.current++;
      setHistoryTick((n) => n + 1);
    },
    [record],
  );

  const undo = useCallback(() => {
    const cur = projectRef.current;
    const prev = past.current.pop();
    if (!cur || !prev) return;
    future.current.push(cur);
    record(diffProjects(cur, prev, 'Undo'));
    lastCommit.current = null;
    const back = keepVisibility(prev, cur);
    projectRef.current = back;
    setProject(back);
    setSelectedId(null);
    historyRev.current++;
    setHistoryTick((n) => n + 1);
  }, [record]);

  const redo = useCallback(() => {
    const cur = projectRef.current;
    const next = future.current.pop();
    if (!cur || !next) return;
    past.current.push(cur);
    record(diffProjects(cur, next, 'Redo'));
    lastCommit.current = null;
    const fwd = keepVisibility(next, cur);
    projectRef.current = fwd;
    setProject(fwd);
    historyRev.current++;
    setHistoryTick((n) => n + 1);
  }, [record]);

  // Keyboard: tools, undo and redo. Typing in a field or a dialog is left alone.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, select, [contenteditable="true"]') || document.querySelector('.modal-backdrop, .popover, .ex-shell')) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
        return;
      }
      // Find: the sheet search, which also searches the drawings' text.
      if (mod && e.key.toLowerCase() === 'f') {
        const box = document.getElementById('sheet-filter') as HTMLInputElement | null;
        if (box) {
          e.preventDefault();
          box.focus();
          box.select();
        }
        return;
      }
      if (mod || e.altKey) return;
      if (e.key === 'Escape' && (legendPickRef.current || numberPickRef.current)) {
        setLegendPick(false);
        setNumberPick(null);
        setTool('select');
        return;
      }
      if (e.key === '?') {
        setAiDialog('shortcuts');
        return;
      }
      if (e.key === '[' || e.key === ']') {
        // Previous / next sheet.
        const sheets = projectRef.current?.sheets ?? [];
        setSheetId((cur) => {
          const i = sheets.findIndex((x) => x.id === cur);
          const next = sheets[Math.min(sheets.length - 1, Math.max(0, i + (e.key === ']' ? 1 : -1)))];
          return next?.id ?? cur;
        });
        setSelectedId(null);
        return;
      }
      const found = TOOLS.find((x) => x.key.toLowerCase() === e.key.toLowerCase());
      if (found) chooseToolRef.current(found.id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo]);

  // Other projects, to copy their types from (the + menu).
  const [otherProjects, setOtherProjects] = useState<ProjectSummary[]>([]);
  useEffect(() => {
    if (popover !== 'newtype') {
      // Cleared on close, so the menu never offers a list from before a switch or a delete.
      setOtherProjects([]);
      return;
    }
    void listProjects().then((list) => setOtherProjects(list.filter((x) => x.id !== projectRef.current?.id)));
  }, [popover]);

  // Desktop app: every so often, and on coming back to the window, bring in the other computer's changes.
  const sheetIdRef = useRef(sheetId);
  sheetIdRef.current = sheetId;
  useEffect(() => {
    if (!syncFolder) return;
    const run = async () => {
      const sync = folderSync.current;
      if (!sync) return;
      let res: PullResult;
      try {
        res = await sync.pull();
      } catch {
        return;
      }
      const openId = projectRef.current?.id;
      // Changed only on the other computer, so nothing here is lost: show the new version.
      if (openId && res.updated.includes(openId)) {
        const fresh = await loadProjectById(openId);
        if (fresh) {
          const keep = sheetIdRef.current;
          await openProjectState(fresh);
          if (keep && fresh.sheets.some((s) => s.id === keep)) setSheetId(keep);
          setToast({ text: 'Updated with changes from your other computer', undo: false });
        }
      }
      const clash = res.conflicts.find((c) => c.id === openId) ?? res.conflicts[0];
      if (clash) setToast({ text: `Changed on both computers: the other computer’s version is kept as “${clash.name}”`, undo: false, sticky: true });
    };
    const timer = window.setInterval(() => void run(), 45000);
    const onFocus = () => void run();
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [syncFolder, openProjectState]);

  /** Desktop app: picks the shared projects folder, then sends this computer's projects there and brings in the other's. */
  async function chooseProjectsFolder(useDefault = false) {
    if (!desktopApi) return;
    const folder = await (useDefault ? desktopApi.useDefaultFolder() : desktopApi.chooseFolder()).catch(() => null);
    if (!folder) return;
    setFolderSetup(null);
    startFolderSync(folder);
    try {
      const res = await folderSync.current!.pull();
      await folderSync.current!.pushMissing();
      const n = res.added.length;
      setToast({ text: `Projects are kept in ${folderLabel(folder)}${n ? ` · ${n} brought in from your other computer` : ''}`, undo: false });
    } catch (e) {
      setToast({ text: `That folder couldn’t be used: ${e instanceof Error ? e.message : String(e)}`, undo: false });
    }
  }

  // Sets added before title blocks were read by OCR (sheets still "Page 3"): read once, by themselves.
  // Sets OCR named before its reading of a set improved: their numbers made consistent again.
  const ocrTried = useRef(new Set<string>());
  useEffect(() => {
    const p = projectRef.current;
    if (!p || busy) return;
    const fromOcr = new Set(activityRef.current.filter((e) => e.source === 'Name sheets from title blocks (OCR)').map((e) => `${e.name}|${/Page (\d+)/.exec(e.detail ?? '')?.[1] ?? ''}`));
    const isOcr = (x: Sheet) => x.ocr || fromOcr.has(`${x.name}|${x.page}`);
    const retidy = new Map<string, Sheet>();
    for (const d of p.docs) {
      if (ocrTried.current.has(`tidy:${d.id}`)) continue;
      ocrTried.current.add(`tidy:${d.id}`);
      const own = p.sheets.filter((x) => x.docId === d.id && !x.superseded && isOcr(x));
      if (own.length < 3) continue;
      const discipline = /electrical/i.test(d.name) ? 'E' : /mechanical|hvac/i.test(d.name) ? 'M' : /plumbing/i.test(d.name) ? 'P' : /structural/i.test(d.name) ? 'S' : /architectural/i.test(d.name) ? 'A' : undefined;
      const numbers = tidySetNumbers(own.map((x) => ({ page: x.page, number: x.name })), discipline);
      for (const x of own) {
        const n = numbers.get(x.page);
        if (n && n !== x.name) retidy.set(x.id, { ...x, name: n, ocr: true });
      }
    }
    if (retidy.size) commit((q) => ({ ...q, sheets: q.sheets.map((x) => retidy.get(x.id) ?? x) }), 'Name sheets from title blocks (OCR)');
    const due = p.docs.filter((d) => !ocrTried.current.has(d.id) && pdfs.has(d.id) && p.sheets.filter((x) => x.docId === d.id && !x.superseded).some((x) => /^Page \d+$/.test(x.name)));
    if (!due.length) return;
    for (const d of due) ocrTried.current.add(d.id);
    void ocrSheetNames(due.map((d) => d.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project?.id, pdfs, busy]);

  // The types of the takeoffs picked on the drawing or in the takeoff list, marked in the list on the left.
  const pickedSet = new Set(selectedId ? [...multiIds, selectedId] : multiIds);
  const linkedTypeIds = project && pickedSet.size ? [...new Set(project.measurements.filter((m) => pickedSet.has(m.id)).map((m) => m.typeId))] : [];
  const linkedKey = linkedTypeIds.join();
  useEffect(() => {
    if (linkedKey) document.querySelector('.source.types .type-item.linked')?.scrollIntoView({ block: 'center' });
  }, [linkedKey]);

  if (!project) return <div className="loading">Opening your project…</div>;

  /**
   * Picks a tool. One that measures a kind of type the active one isn't (Fill needs an area
   * type) takes the first type of that kind, and says so, rather than doing nothing.
   */
  function chooseTool(id: Tool) {
    if (!page) return;
    const need: Kind | null = id === 'fill' ? 'area' : id === 'symbol' ? 'count' : id === 'trace' ? 'linear' : null;
    const current = projectRef.current?.types.find((t) => t.id === activeTypeId);
    if ((need && current?.kind !== need) || (id === 'measure' && !current)) {
      const pick = projectRef.current?.types.find((t) => !need || t.kind === need);
      if (!pick) {
        const what = need === 'area' ? 'an area' : need === 'count' ? 'a count' : need === 'linear' ? 'a length' : 'a';
        setToast({ text: `Add ${what} type first, with + next to Takeoff types.`, undo: false });
        return;
      }
      setActiveTypeId(pick.id);
      // A note, so it doesn't take the place of a toast that can still undo something.
      if (!(toast?.undo && toast.after === historyRev.current)) setToast({ text: `Taking off as ${pick.name}. Pick another type on the left to change it.`, undo: false });
    }
    setTool(id);
  }
  chooseToolRef.current = chooseTool;

  const updateSheet = (id: string, patch: Partial<Sheet>, source: string) =>
    commit((p) => ({ ...p, sheets: p.sheets.map((s) => (s.id === id ? { ...s, ...patch } : s)) }), source);
  const updateType = (type: TakeoffType) =>
    commit((p) => ({ ...p, types: p.types.map((t) => (t.id === type.id ? type : t)) }), 'Edit type', `type:${type.id}`);

  const activeType = project.types.find((t) => t.id === activeTypeId) ?? null;
  // Only types that still exist and are measured like the active one (count, length or area).
  const partnerTypes = activeType ? project.types.filter((t) => t.id !== activeType.id && t.kind === activeType.kind && partnerTypeIds.includes(t.id)) : [];
  /** One takeoff, and the same geometry for each type taken off with it. */
  const withPartners = <M extends Measurement>(m: M): M[] => [m, ...partnerTypes.map((t) => ({ ...m, id: newId(), typeId: t.id }))];
  const editingType = project.types.find((t) => t.id === editingTypeId) ?? null;
  const editingDirty = !!editingType && editSnapshot.current?.id === editingType.id && JSON.stringify(editingType) !== editSnapshot.current.json;
  const selected = project.measurements.find((m) => m.id === selectedId) ?? null;
  const selectedType = selected ? project.types.find((t) => t.id === selected.typeId) : undefined;
  const sheetMeasurements = sheet ? project.measurements.filter((m) => m.sheetId === sheet.id) : [];
  // Takeoffs of hidden types are left off the drawing (they still count everywhere else).
  const hiddenTypes = new Set(project.types.filter((t) => t.hidden).map((t) => t.id));
  const shownMeasurements = hiddenTypes.size ? sheetMeasurements.filter((m) => !hiddenTypes.has(m.typeId)) : sheetMeasurements;
  // Picked takeoffs still on this sheet (an undo may have taken some away).
  const picked = sheetMeasurements.filter((m) => multiIds.includes(m.id));
  const canUndo = past.current.length > 0;
  const canRedo = future.current.length > 0;

  /** Adds one drawing file to the open project: stored, split into sheets named from their title blocks, scales read. */
  async function addDrawingData(name: string, data: ArrayBuffer) {
    const docId = newId();
    await savePdf(docId, data);
    const pdf = await openPdf(data);
    const read = await sheetsOf(pdf, docId, projectRef.current?.units, (n, of) => setBusy(`Reading ${name}: sheet ${n} of ${of}`));
    const { noText } = read;
    let sheets = read.sheets;
    // Sheets whose title block has no text (drawn as linework, or scanned): read by OCR.
    sheets = await namedByOcr(pdf, sheets, name);
    ocrTried.current.add(docId);
    setPdfs((m) => new Map(m).set(docId, withOcrText(pdf, pageOcr, APP_OCR)));
    commit((p) => ({ ...p, docs: [...p.docs, { id: docId, name }], sheets: [...p.sheets, ...sheets] }), 'Add drawings');
    setSheetId((cur) => cur ?? sheets[0]?.id ?? null);
    return { sheets, noText };
  }

  /** A spec file's PDF, opened once. */
  function specPdfOf(docId: string): Promise<PDFDocumentProxy | null> {
    let p = specPdfs.current.get(docId);
    if (!p) {
      p = loadPdf(docId).then((d) => (d ? openPdf(d) : null)).catch(() => null);
      specPdfs.current.set(docId, p);
    }
    return p;
  }

  /** Adds specification files: kept like drawings, each read into its sections once. */
  async function addSpecs(files: FileList | (File | { name: string; data: ArrayBuffer })[]) {
    const raw = [...files].filter((f) => ('data' in f ? true : /pdf$/i.test(f.type) || /\.pdf$/i.test(f.name)));
    // A combined file added here: its drawings go to the set, the rest is read.
    const list: { name: string; data: ArrayBuffer }[] = [];
    for (const f of raw) {
      const item = 'data' in f ? f : { name: f.name, data: await f.arrayBuffer() };
      const split = 'data' in f ? null : await splitCombined(item.name, item.data);
      if (!split) {
        list.push(item);
        continue;
      }
      if (split.drawings) {
        setBusy(`Reading ${split.drawings.name}…`);
        await addDrawingData(split.drawings.name, split.drawings.data);
        setBusy(null);
      }
      if (split.spec) list.push(split.spec);
    }
    const added: SpecDoc[] = [];
    const failed: string[] = [];
    for (const [i, f] of list.entries()) {
      const docId = newId();
      const label = list.length > 1 ? `${f.name} (file ${i + 1} of ${list.length})` : f.name;
      try {
        const data = f.data;
        await savePdf(docId, data);
        const pdf = await openPdf(data);
        specPdfs.current.set(docId, Promise.resolve(pdf));
        setSpecReading({ name: label, page: 0, of: pdf.numPages });
        // An addendum (by its name, or its first page): read for what it changes as well.
        let addendum = addendumNumber(f.name);
        if (addendum === null) {
          const first = (await pageTexts(await pdf.getPage(1)).catch(() => [])).map((t) => t.str).join(' ');
          if (/\baddend(um|a)\b/i.test(first) && !/specifications?\b.*\bdivision/i.test(first)) addendum = addendumNumber(first);
        }
        const book = await readSpec(
          docId,
          f.name,
          pdf.numPages,
          async (n) => pageTexts(await pdf.getPage(n)).catch(() => []),
          (n) => setSpecReading({ name: label, page: n, of: pdf.numPages }),
          addendum !== null ? { addendum } : {},
        );
        added.push({ id: docId, name: f.name, book });
      } catch {
        failed.push(f.name);
      }
    }
    setSpecReading(null);
    if (!added.length) {
      if (failed.length) setToast({ text: `Could not read ${failed.join(', ')}`, undo: false });
      return;
    }
    commit((p) => ({ ...p, specs: [...(p.specs ?? []), ...added] }), added.length === 1 ? 'Add specification' : `Add ${added.length} spec files`);
    const sections = mergeSections(added.map((d) => d.book!));
    const first = sections.find((x) => !x.missing && x.pages.length && !/^00|^01/.test(x.key)) ?? sections.find((x) => x.pages.length);
    if (first) setSpecTarget({ docId: first.docId, page: first.pages[0], key: first.key, n: Date.now() });
    const missing = sections.filter((x) => x.missing).length;
    setToast({
      text: `Read ${sections.length - missing} section${sections.length - missing === 1 ? '' : 's'} from ${added.length === 1 ? added[0].name : `${added.length} files`}${missing ? `; ${missing} listed as “To follow”` : ''}${failed.length ? `. Could not read ${failed.join(', ')}` : ''}.`,
      undo: false,
    });
  }

  function removeSpec(docId: string) {
    removeFiles('specs', [docId]);
  }

  /** Files: renamed, reordered, removed (drawing sets with their sheets and takeoffs). */
  function renameFile(kind: 'drawings' | 'specs', id: string, name: string) {
    if (kind === 'drawings') commit((p) => ({ ...p, docs: p.docs.map((d) => (d.id === id ? { ...d, name } : d)) }), 'Rename drawing file');
    else commit((p) => ({ ...p, specs: (p.specs ?? []).map((d) => (d.id === id ? { ...d, name, ...(d.book ? { book: { ...d.book, name } } : {}) } : d)) }), 'Rename spec file');
  }
  function reorderFiles(kind: 'drawings' | 'specs', ids: string[]) {
    const rank = new Map(ids.map((id, i) => [id, i]));
    const by = <T extends { id: string }>(list: T[]) => [...list].sort((a, b) => (rank.get(a.id) ?? 1e9) - (rank.get(b.id) ?? 1e9));
    if (kind === 'specs') return commit((p) => ({ ...p, specs: by(p.specs ?? []) }), 'Reorder spec files');
    commit((p) => {
      const docs = by(p.docs);
      const at = new Map(docs.map((d, i) => [d.id, i]));
      // Sheets follow their files; within a file they keep their order.
      const sheets = p.sheets.map((sh, i) => ({ sh, i })).sort((a, b) => (at.get(a.sh.docId) ?? 1e9) - (at.get(b.sh.docId) ?? 1e9) || a.i - b.i).map((x) => x.sh);
      return { ...p, docs, sheets };
    }, 'Reorder drawing files');
  }
  async function removeFiles(kind: 'drawings' | 'specs', ids: string[]) {
    const p0 = projectRef.current!;
    const gone = new Set(ids);
    if (kind === 'specs') {
      const names = (p0.specs ?? []).filter((d) => gone.has(d.id)).map((d) => d.name);
      commit((p) => ({ ...p, specs: (p.specs ?? []).filter((d) => !gone.has(d.id)) }), names.length === 1 ? 'Remove specification' : `Remove ${names.length} spec files`);
      setToast({ text: names.length === 1 ? `Removed ${names[0]}` : `Removed ${names.length} spec files`, undo: true });
      return;
    }
    const sheetIds = new Set(p0.sheets.filter((x) => gone.has(x.docId)).map((x) => x.id));
    const count = p0.measurements.filter((m) => sheetIds.has(m.sheetId)).length;
    const names = p0.docs.filter((d) => gone.has(d.id)).map((d) => d.name);
    if (count) {
      const ok = await askConfirm(`Remove ${names.length === 1 ? names[0] : `${names.length} drawing files`} and ${count} takeoff${count === 1 ? '' : 's'} on ${names.length === 1 ? 'it' : 'them'}?`, { confirmLabel: 'Remove', danger: true });
      if (!ok) return;
    }
    commit((p) => ({ ...p, docs: p.docs.filter((d) => !gone.has(d.id)), sheets: p.sheets.filter((x) => !gone.has(x.docId)), measurements: p.measurements.filter((m) => !sheetIds.has(m.sheetId)) }), names.length === 1 ? 'Remove drawings' : `Remove ${names.length} drawing files`);
    if (sheetId && sheetIds.has(sheetId)) setSheetId(projectRef.current!.sheets[0]?.id ?? null);
    setToast({ text: names.length === 1 ? `Removed ${names[0]}` : `Removed ${names.length} drawing files`, undo: true });
  }
  function reorderSheets(docId: string, ids: string[]) {
    commit((p) => {
      const queue = ids.map((id) => p.sheets.find((x) => x.id === id)!).filter(Boolean);
      return { ...p, sheets: p.sheets.map((x) => (x.docId === docId ? (queue.shift() ?? x) : x)) };
    }, 'Reorder sheets');
  }
  async function removeSheets(ids: string[]) {
    const p0 = projectRef.current!;
    const gone = new Set(ids);
    const count = p0.measurements.filter((m) => gone.has(m.sheetId)).length;
    const label = ids.length === 1 ? (p0.sheets.find((x) => x.id === ids[0])?.name ?? 'this sheet') : `${ids.length} sheets`;
    if (count) {
      const ok = await askConfirm(`Remove ${label} and ${count} takeoff${count === 1 ? '' : 's'} on ${ids.length === 1 ? 'it' : 'them'}?`, { confirmLabel: 'Remove', danger: true });
      if (!ok) return;
    }
    commit((p) => ({ ...p, sheets: p.sheets.filter((x) => !gone.has(x.id)), measurements: p.measurements.filter((m) => !gone.has(m.sheetId)) }), `Remove ${label}`);
    if (sheetId && gone.has(sheetId)) setSheetId(projectRef.current!.sheets[0]?.id ?? null);
    setToast({ text: `Removed ${label}`, undo: true });
  }

  /** Sheets still called "Page N" (no text in their title block): their numbers and titles read by OCR. */
  async function namedByOcr(pdf: PDFDocumentProxy, sheets: Sheet[], name: string): Promise<Sheet[]> {
    const unnamed = sheets.filter((x) => /^Page \d+$/.test(x.name));
    if (!unnamed.length) return sheets;
    const named = new Map<string, { number?: string; title?: string }>();
    for (const [i, x] of unnamed.entries()) {
      setBusy(`Reading title blocks of ${name}: ${i + 1} of ${unnamed.length}`);
      try {
        named.set(x.id, await ocrTitleBlock(await pdf.getPage(x.page)));
      } catch (e) {
        setToast({ text: `Could not read the title blocks of ${name}: ${e instanceof Error ? e.message : String(e)}`, undo: false });
        break;
      }
    }
    const discipline = /electrical/i.test(name) ? 'E' : /mechanical|hvac/i.test(name) ? 'M' : /plumbing/i.test(name) ? 'P' : /structural/i.test(name) ? 'S' : /architectural/i.test(name) ? 'A' : /civil/i.test(name) ? 'C' : /landscape/i.test(name) ? 'L' : undefined;
    const numbers = tidySetNumbers(
      unnamed.map((x) => ({ page: x.page, number: named.get(x.id)?.number })),
      discipline,
    );
    return sheets.map((x) => {
      if (!/^Page \d+$/.test(x.name)) return x;
      const r = named.get(x.id);
      const number = numbers.get(x.page);
      return number ? { ...x, name: number, ocr: true, ...(r?.title && !x.title ? { title: r.title } : {}) } : x;
    });
  }

  /** The menu's way to the same, for sets added before OCR; also run by itself on sets that need it (`only`). */
  async function ocrSheetNames(only?: string[]) {
    const p = projectRef.current!;
    const renamed = new Map<string, Sheet>();
    try {
      for (const d of p.docs) {
        if (only && !only.includes(d.id)) continue;
        const own = p.sheets.filter((x) => x.docId === d.id);
        if (!own.some((x) => /^Page \d+$/.test(x.name))) continue;
        const pdf = pdfsRef.current.get(d.id);
        if (!pdf) continue;
        for (const x of await namedByOcr(pdf, own, d.name)) if (x.name !== p.sheets.find((y) => y.id === x.id)?.name) renamed.set(x.id, x);
      }
    } finally {
      setBusy(null);
    }
    if (!renamed.size) return only ? undefined : setToast({ text: 'No sheet numbers could be read from those title blocks.', undo: false });
    commit((q) => ({ ...q, sheets: q.sheets.map((x) => renamed.get(x.id) ?? x) }), 'Name sheets from title blocks (OCR)');
    setToast({ text: `Named ${renamed.size} sheet${renamed.size === 1 ? '' : 's'} from their title blocks.`, undo: true });
  }

  async function upload(files: FileList | File[]) {
    // Desktop app: drawings added to the blank starting project make it a real job with a
    // folder of its own, so it gets its name first (offered from the file name).
    const open = projectRef.current;
    if (syncFolder && open && !open.docs.length && !open.measurements.length && open.name === 'Untitled project') {
      const first = Array.from(files)[0]?.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim() ?? '';
      const name = await askText('Name this project', { initial: first, hint: `Its drawings and takeoffs are kept in a folder with this name in ${folderLabel(syncFolder)}.` });
      if (name === null) return;
      if (name.trim()) commit((p) => ({ ...p, name: name.trim() }), 'Rename project');
    }
    // Originals first, then addenda by number: a re-issued sheet then follows the sheet it replaces.
    const byName = new Map(Array.from(files).map((f) => [f.name, f]));
    const specParts: { name: string; data: ArrayBuffer }[] = [];
    for (const file of issueOrder([...byName.keys()]).map((n) => byName.get(n)!)) {
      setBusy(`Reading ${file.name}…`);
      let data = await file.arrayBuffer();
      let name = file.name;
      // Specification and drawings in one file: split them, the drawings here, the rest read as the spec.
      const split = await splitCombined(name, data);
      if (split) {
        if (split.spec) specParts.push(split.spec);
        if (!split.drawings) continue;
        ({ name, data } = split.drawings);
      }
      const { sheets, noText } = await addDrawingData(name, data);
      setBusy(null);
      // What is ready: scales read, and sheets the automatic tools can't read.
      const scaled = sheets.filter((x) => x.metersPerPoint).length;
      const parts = [
        `Added ${sheets.length} sheet${sheets.length === 1 ? '' : 's'}`,
        scaled === sheets.length ? 'every scale read' : `${scaled} scales read, ${sheets.length - scaled} to set`,
        ...(noText ? [`${noText} without text (tags can't be read there)`] : []),
      ];
      setToast({ text: `${parts.join(' · ')}`, undo: false, action: { label: 'Fix sheet numbers', run: () => startNumberPick('number') } });
      await offerRevision(sheets);
    }
    setBusy(null);
    supersedeReissued();
    if (specParts.length) await addSpecs(specParts);
  }

  /**
   * A tender bound as one PDF (the project manual and the drawings together): offered to be split
   * in two by page size, the drawings to the set and the letter-size pages to the specification.
   * Null when the file is all one kind or the split is declined.
   */
  async function splitCombined(name: string, data: ArrayBuffer): Promise<{ drawings?: { name: string; data: ArrayBuffer }; spec?: { name: string; data: ArrayBuffer } } | null> {
    let kinds;
    try {
      const pdf = await openPdf(data);
      kinds = await pageKinds(pdf);
      void pdf.destroy();
    } catch {
      return null;
    }
    if (!isCombined(kinds)) {
      // A document, not drawings (an addendum, a spec): read it as such.
      if (kinds.every((k) => k === 'doc') && /addend|spec|manual/i.test(name)) return { spec: { name, data } };
      return null;
    }
    const docs = pagesOf(kinds, 'doc');
    const sheets = pagesOf(kinds, 'sheet');
    setBusy(null);
    const ok = await askConfirm(
      `${name} holds ${docs.length} letter-size pages (the specification and reports) and ${sheets.length} drawing sheets. Split it, the drawings into the set and the rest read as the specification?`,
      { confirmLabel: 'Split' },
    );
    if (!ok) return null;
    setBusy(`Splitting ${name}…`);
    const base = name.replace(/\.pdf$/i, '');
    const [dwg, spec] = await splitPdf(data, [sheets, docs]);
    setBusy(null);
    return { drawings: { name: `${base} - Drawings.pdf`, data: dwg }, spec: { name: `${base} - Specifications.pdf`, data: spec } };
  }

  /**
   * Sheets an addendum or revision re-issued (same number, title and size in a later addendum
   * file) are marked superseded, so the tools take off the latest drawing only, not both. Ones
   * with takeoffs are left to the offer to move them onto the re-issue.
   */
  function supersedeReissued() {
    const p = projectRef.current!;
    const order = issueOrder(p.docs.map((d) => d.name));
    const files = [...p.docs].sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name)).map((d) => ({ id: d.id, file: d.name }));
    const newer = reissued(
      p.sheets.filter((x) => !x.superseded),
      files,
    );
    const old = [...newer.keys()].filter((id) => !p.measurements.some((m) => m.sheetId === id));
    if (!old.length) return;
    const gone = new Set(old);
    commit((q) => ({ ...q, sheets: q.sheets.map((x) => (gone.has(x.id) ? { ...x, name: `${x.name} (superseded)`, superseded: true } : x)) }), 'Mark re-issued sheets');
    setToast({ text: `${old.length} sheet${old.length === 1 ? ' an addendum re-issued is' : 's addenda re-issued are'} marked superseded: the tools take off the latest.`, undo: true });
  }

  /**
   * New sheets with the numbers of sheets already in the project (an addendum, a
   * re-issue): offer to move the old sheets' takeoffs onto them. Takeoffs keep their
   * place on the page, so only sheets of the same size are matched.
   */
  async function offerRevision(added: Sheet[]) {
    const p = projectRef.current!;
    const addedIds = new Set(added.map((x) => x.id));
    const pairs = added.flatMap((n) => {
      if (/^Page \d+$/.test(n.name)) return [];
      const old = p.sheets.find(
        (o) => !addedIds.has(o.id) && !o.superseded && o.name === n.name && Math.abs(o.width - n.width) < 1 && Math.abs(o.height - n.height) < 1,
      );
      return old ? [{ old, n }] : [];
    });
    const withTakeoffs = pairs.filter(({ old }) => p.measurements.some((m) => m.sheetId === old.id));
    if (!withTakeoffs.length) return;
    const list = withTakeoffs.map(({ n }) => n.name);
    const yes = await askConfirm(
      `${list.length === 1 ? 'A new sheet has the number of a sheet' : `${list.length} new sheets have the numbers of sheets`} you've taken off (${list.slice(0, 6).join(', ')}${list.length > 6 ? '…' : ''}). Move those takeoffs onto the new revision? The old sheets stay, marked superseded.`,
      { confirmLabel: 'Move takeoffs' },
    );
    if (!yes) return;
    const move = new Map(withTakeoffs.map(({ old, n }) => [old.id, n]));
    commit(
      (q) => ({
        ...q,
        measurements: q.measurements.map((m) => (move.has(m.sheetId) ? { ...m, sheetId: move.get(m.sheetId)!.id } : m)),
        sheets: q.sheets.map((x) => {
          // The old sheet is kept for reference; the new one keeps a scale set by hand on the old.
          if (move.has(x.id)) return { ...x, name: `${x.name} (superseded)`, superseded: true };
          // A scale set by hand on the old sheet wins over one read from the new sheet's text.
          const from = withTakeoffs.find((w) => w.n.id === x.id)?.old;
          const handSet = from?.metersPerPoint && (from.scaleSource === 'preset' || from.scaleSource === 'calibrated');
          // So does the number of floors it stands for.
          const y = from?.repeat ? { ...x, repeat: from.repeat } : x;
          return from && handSet && (!x.metersPerPoint || x.scaleSource === 'detected')
            ? { ...y, metersPerPoint: from.metersPerPoint, scaleLabel: from.scaleLabel, scaleSource: from.scaleSource }
            : y;
        }),
      }),
      'New revision',
    );
    setSheetId(withTakeoffs[0].n.id);
    setToast({ text: `Moved takeoffs onto ${list.length} new sheet${list.length === 1 ? '' : 's'}`, undo: true });
  }

  /** Saves the open project now (rather than on the autosave timer), before switching away. */
  const flush = async () => {
    await flushActivity();
    if (projectRef.current) await saveProject(projectRef.current);
  };
  flushAllRef.current = async () => {
    await flush();
    await folderSync.current?.flush();
  };

  /** Desktop app: opens the open project's folder in Finder or Explorer (writing it first if needed). */
  async function revealProjectFolder() {
    const sync = folderSync.current;
    const id = projectRef.current?.id;
    if (!sync || !id || !desktopApi) return;
    await flushAllRef.current();
    const at = await sync.whereIs(id);
    if (at && 'root' in at) await desktopApi.linked?.reveal(at.root, at.dir);
    else if (at) await desktopApi.revealProject(at.dir);
  }

  /** Desktop app: opens projects from a folder anyone with access can open (shared or local); they're saved back there. */
  async function openFromFolder() {
    const sync = folderSync.current;
    if (!sync) return;
    await flushAllRef.current();
    try {
      const res = await sync.openFromFolder();
      if (!res) return;
      if (!res.ids.length) {
        setToast({ text: `No Takeoff AI projects in ${folderLabel(res.picked)}. Pick a project's folder (it holds project.json), or the folder above it.`, undo: false });
        return;
      }
      setLinkedFolders(new Map((await sync.refresh()).map((e) => [e.id, e.root])));
      await switchProject(res.ids[0]);
      setToast({
        text: res.inMain
          ? `Opened ${res.names[0]} from your projects folder`
          : `Opened ${res.names.length === 1 ? res.names[0] : `${res.names.length} projects`} from ${folderLabel(res.picked)}. Changes save back there, so everyone with that folder sees them.`,
        undo: false,
      });
    } catch (e) {
      setToast({ text: `That folder couldn’t be opened: ${e instanceof Error ? e.message : String(e)}`, undo: false });
    }
  }

  /** Desktop app: moves the open project into a shared folder of the user's choosing, so others can open it. */
  async function shareProjectFolder() {
    const sync = folderSync.current;
    const p = projectRef.current;
    if (!sync || !p?.id) return;
    await flushAllRef.current();
    try {
      const root = await sync.shareTo(p.id, p.name);
      if (!root) return;
      setLinkedFolders(new Map((await sync.refresh()).map((e) => [e.id, e.root])));
      setToast({ text: `${p.name} is now kept in ${folderLabel(root)}. Anyone with that folder can open it: More › Open a project from a folder.`, undo: false, sticky: true });
    } catch (e) {
      setToast({ text: `The project couldn’t be moved there: ${e instanceof Error ? e.message : String(e)}`, undo: false });
    }
  }

  /**
   * Switches a project between metric and imperial at any point. Takeoffs are kept in sheet
   * points, so every quantity converts by itself; type heights and sizes are converted here.
   * Numbers typed into material formulas (a stud spacing of 0.61) are left for the user to check.
   */
  async function switchUnits(units: Units) {
    const p = projectRef.current;
    if (!p || p.units === units) return;
    const hasFormulaNumbers = p.types.some((t) => t.items.some((i) => /\d*\.\d+|\b\d{2,}\b/.test(i.formula)));
    if (p.types.length || p.measurements.length) {
      const ok = await askConfirm(
        `Switch this project to ${units === 'metric' ? 'metric (m, m²)' : 'imperial (ft, SF)'}? Quantities and type heights convert automatically.${hasFormulaNumbers ? ' Numbers typed into material formulas (like a stud spacing) stay as they are, so check those.' : ''}`,
        { confirmLabel: 'Switch units' },
      );
      if (!ok) return;
    }
    commit((q) => projectInUnits(q, units), 'Units');
    setToast({ text: `Project now in ${units}`, undo: true });
  }

  async function startNewProject(units: Units) {
    const name = await askText('New project', {
      initial: '',
      hint: syncFolder ? `Its drawings and takeoffs are kept in a folder with this name in ${folderLabel(syncFolder)}.` : 'The job name, e.g. Sample Lodge.',
    });
    if (name === null) return;
    const fresh = await createProjectNamed(name.trim() || 'Untitled project', units);
    setToast({ text: syncFolder ? `Created ${fresh.name} in ${folderLabel(syncFolder)}` : `New ${units} project: ${fresh.name}`, undo: false });
  }

  /** Makes a new project, with the user's starting types, and opens it. */
  async function createProjectNamed(name: string, units: Units): Promise<Project> {
    await flush();
    const fresh = { ...newProject(units), name };
    // The user's own starting types, when they saved a set in these units.
    const starter = await loadStarterTypes();
    if (starter?.units === units && starter.types.length) {
      fresh.types = starter.types.map((t) => ({ ...t, id: newId(), items: t.items.map((it) => ({ ...it, id: newId() })) }));
    }
    await saveProject(fresh);
    // Desktop app: the project's folder is made now, not on the first takeoff.
    await folderSync.current?.push(fresh.id!).catch(() => undefined);
    await openProjectState(fresh);
    return fresh;
  }

  async function switchProject(id: string) {
    await flush();
    const p = await loadProjectById(id);
    if (!p) {
      await notify('That project could not be opened. It may have been deleted in another window.');
      return;
    }
    await openProjectState(p);
  }

  /**
   * A copy of the open project to change separately (a bid alternate, another option), named
   * first, with or without its takeoffs. Its drawings are copied too, so deleting one project
   * never takes the other's. The original is only read, never written.
   */
  async function duplicateProject() {
    const p = projectRef.current!;
    const answer = await askTextChoice('Duplicate this project', {
      initial: copyName(p.name, new Set((await listProjects()).map((x) => x.name))),
      hint: 'The copy’s name. You can rename it any time from Projects.',
      choices: [
        { value: 'with', label: 'With takeoffs', hint: 'Everything: drawings, scales, types and every takeoff.' },
        { value: 'without', label: 'Without takeoffs', hint: 'Drawings, specs, scales and takeoff types, ready to measure again.' },
      ],
      confirmLabel: 'Duplicate',
    });
    if (!answer) return;
    setBusy('Duplicating the project…');
    try {
      await flush();
      const from = projectRef.current!;
      const withTakeoffs = answer.choice !== 'without';
      const { copy, pdfIds } = duplicateProjectData(from, { name: answer.text.trim() || copyName(from.name, new Set()), withTakeoffs });
      // Storage writes don't throw (they're made safe for private windows), so each copy is
      // read back: a full disk must not leave a copy with blank sheets.
      const written: string[] = [];
      for (const [fromId, to] of pdfIds) {
        const data = await loadPdf(fromId);
        if (!data) continue;
        await savePdf(to, data);
        if (!(await loadPdf(to))) {
          for (const id of written) await deletePdf(id);
          throw new Error('There is not enough storage space on this computer to copy the drawings. Nothing was duplicated.');
        }
        written.push(to);
      }
      await saveProject(copy);
      // The history goes with the takeoffs; a copy without them starts a history of its own.
      await saveActivity(copy.id!, withTakeoffs ? activityRef.current : []);
      await openProjectState(copy);
      setToast({ text: `Opened ${copy.name}${withTakeoffs ? '' : ', without takeoffs'}. The original is unchanged.`, undo: false });
    } catch (e) {
      setToast({ text: `Something went wrong: ${e instanceof Error ? e.message : String(e)}`, undo: false });
    } finally {
      setBusy(null);
    }
  }

  /** Renames a project, open or not; on the desktop app its folder follows the name. */
  async function renameProject(id: string) {
    const open = projectRef.current;
    const target = id === open?.id ? open : await loadProjectById(id);
    if (!target) return;
    const name = (await askText('Rename project', { initial: target.name }))?.trim();
    if (!name || name === target.name) return;
    if (id === open?.id) commit((q) => ({ ...q, name }), 'Rename project');
    else {
      // Only the name changes: the stored project is read fresh and written back with it.
      const fresh = await loadProjectById(id);
      if (!fresh) return;
      await saveProject({ ...fresh, name });
      // Saving marks a project as the one to open next time: that stays the open one.
      if (open) await saveProject(open);
    }
    setToast({ text: `Renamed to ${name}`, undo: id === open?.id });
  }

  async function removeProject(id: string) {
    const target = id === project!.id ? project! : await loadProjectById(id);
    if (!target) return;
    const ok = await askConfirm(
      `Delete “${target.name}” with its drawings, takeoffs and history from this computer? Save it to a file first if you may need it again.`,
      { confirmLabel: 'Delete project', danger: true },
    );
    if (!ok) return;
    await deleteProject(target);
    if (id === project!.id) {
      const next = await loadCurrentProject();
      await openProjectState(next ?? newProject(project!.units));
    }
    setPopover(null);
    setToast({ text: `Deleted ${target.name}`, undo: false });
  }

  async function saveProjectFile() {
    setBusy('Saving the project file…');
    try {
      await flush();
      const { blob, missing } = await writeProjectFile(project!, activityRef.current, async (id) => await loadPdf(id));
      const filename = `${project!.name.replace(/[^\w\- ]+/g, '').trim() || 'takeoff'}.takeoff`;
      const result = await saveFile(filename, blob);
      if (result === 'failed') await notify('The project file could not be saved here. Try again in a moment.');
      else if (missing.length) await notify(`Saved, but these drawings were missing from this browser and are not in the file: ${missing.join(', ')}.`);
    } finally {
      setBusy(null);
    }
  }

  async function openProjectFile(file: File) {
    setBusy(`Opening ${file.name}…`);
    try {
      // Opening a file always makes new projects; say so when a name is already taken.
      const names = new Set((await listProjects()).map((p) => p.name));
      await flush();
      let last: Project | null = null;
      // Each project is saved as soon as it is read, so a big backup is never all in memory.
      const count = await readProjectFiles(file, async (opened) => {
        if (names.has(opened.project.name)) opened.project = { ...opened.project, name: `${opened.project.name} (copy)` };
        names.add(opened.project.name);
        for (const [id, data] of opened.pdfs) await savePdf(id, data);
        await saveProject(opened.project);
        if (opened.project.id) await saveActivity(opened.project.id, opened.activity);
        last = opened.project;
      });
      const opened = last as Project | null;
      if (opened) await openProjectState(opened);
      setToast({ text: count === 1 ? `Opened ${opened?.name}` : `Restored ${count} projects from the backup`, undo: false });
    } catch (e) {
      await notify(e instanceof Error ? e.message : 'That file could not be opened.');
    } finally {
      setBusy(null);
    }
  }

  /** Saves every project, with its history and drawings, in one backup file. */
  async function backupAll() {
    setBusy('Backing up every project…');
    try {
      await flush();
      const list = await listProjects();
      const entries: { project: Project; activity: ActivityEvent[] }[] = [];
      for (const summary of list) {
        const p = await loadProjectById(summary.id);
        if (p) entries.push({ project: p, activity: await loadActivity(summary.id) });
      }
      const { blob, missing } = await writeBackup(entries, loadPdf);
      const date = new Date().toISOString().slice(0, 10);
      if ((await saveFile(`Takeoff AI backup ${date}.zip`, blob)) === 'failed') setToast({ text: 'The backup could not be saved.', undo: false });
      else if (missing.length)
        await notify(`Backed up ${entries.length} projects, but these drawings were not in this browser and are not in the backup: ${missing.join(', ')}. Add them again to those projects.`);
      else setToast({ text: `Backed up ${entries.length} project${entries.length === 1 ? '' : 's'}`, undo: false });
    } catch (e) {
      setToast({ text: `Something went wrong: ${e instanceof Error ? e.message : String(e)}`, undo: false });
    } finally {
      setBusy(null);
    }
  }

  async function installApp() {
    const result = await promptInstall();
    if (result === 'manual')
      await notify(
        'To install Takeoff AI: in Safari choose File › Add to Dock; in Chrome or Edge click the install button at the right of the address bar. It then opens in its own window, works offline and updates itself.',
      );
  }

  launchHandler.current = (files: File[]) => {
    const takeoff = files.find((f) => /\.(takeoff|zip)$/i.test(f.name));
    if (takeoff) void openProjectFile(takeoff);
    const pdfFiles = files.filter((f) => /\.pdf$/i.test(f.name));
    if (pdfFiles.length) {
      const dt = new DataTransfer();
      pdfFiles.forEach((f) => dt.items.add(f));
      void upload(dt.files);
    }
  };

  async function removeDrawings(docId: string) {
    const doc = project!.docs.find((d) => d.id === docId);
    const sheetIds = new Set(project!.sheets.filter((s) => s.docId === docId).map((s) => s.id));
    const count = project!.measurements.filter((m) => sheetIds.has(m.sheetId)).length;
    const ok = await askConfirm(
      `Remove ${doc?.name ?? 'this drawing set'}${count ? ` and its ${count} takeoff${count === 1 ? '' : 's'}` : ''}? Its sheets leave the project.`,
      { confirmLabel: 'Remove', danger: true },
    );
    if (!ok) return;
    commit(
      (p) => ({
        ...p,
        docs: p.docs.filter((d) => d.id !== docId),
        sheets: p.sheets.filter((s) => s.docId !== docId),
        measurements: p.measurements.filter((m) => !sheetIds.has(m.sheetId)),
      }),
      'Remove drawings',
    );
    if (sheetId && sheetIds.has(sheetId)) setSheetId(project!.sheets.find((s) => !sheetIds.has(s.id))?.id ?? null);
    setToast({ text: `Removed ${doc?.name ?? 'drawings'}`, undo: true });
  }

  /** Desktop app: where the open project is kept (written first if needed). */
  async function projectDir(): Promise<{ dir: string } | { root: string; dir: string } | null> {
    const sync = folderSync.current;
    const id = projectRef.current?.id;
    if (!sync || !id) return null;
    await flushAllRef.current();
    return sync.whereIs(id);
  }

  /** Desktop app: saves an export in the open project's Exports folder; null when it has no folder (the browser). */
  async function saveToProject(filename: string, blob: Blob): Promise<string | null> {
    if (!desktopApi?.writeExport) return null;
    const at = await projectDir().catch(() => null);
    if (!at) return null;
    if ('root' in at) return desktopApi.linked ? desktopApi.linked.writeExport(at.root, at.dir, filename, await blob.arrayBuffer()) : null;
    return desktopApi.writeExport(at.dir, filename, await blob.arrayBuffer());
  }

  /** Saves an export: in the project's own folder on the desktop app, as a download in the browser. */
  async function saveOutput(filename: string, blob: Blob): Promise<'saved' | 'declined' | 'failed'> {
    const path = await saveToProject(filename, blob).catch(() => null);
    if (!path) return saveFile(filename, blob);
    setToast({ text: `Saved ${filename} in this project’s Exports folder`, undo: false, action: desktopApi?.showFile ? { label: 'Show', run: () => void desktopApi!.showFile!(path) } : undefined });
    return 'saved';
  }

  /** Named as the bid workbooks are: "<project> - Takeoff by Division <date>.xlsx". */
  const workbookName = () =>
    `${projectRef.current!.name.replace(/[^\w\- ]+/g, '').trim() || 'takeoff'} - Takeoff by Division ${new Date().toISOString().slice(0, 10)}.xlsx`;

  async function exportExcel() {
    setBusy('Building the Excel file…');
    try {
      const blob = await exportWorkbook(project!, activityRef.current, roomOf);
      if ((await saveOutput(workbookName(), blob)) === 'failed') {
        await notify('The Excel file could not be saved here. Try again in a moment.');
      }
    } finally {
      setBusy(null);
    }
  }

  /** Copies another project's types (with their assemblies) into this one, skipping names already here. */
  async function importTypes(fromId: string) {
    const from = await loadProjectById(fromId);
    if (!from) {
      setToast({ text: 'That project could not be opened. It may have been deleted.', undo: false });
      return;
    }
    if (!from.types.length) {
      setToast({ text: `${from.name} has no takeoff types to copy.`, undo: false });
      return;
    }
    const p = projectRef.current!;
    const have = new Set(p.types.map((t) => t.name));
    // Heights, sizes and item units come across in this project's units.
    const types = from.types
      .filter((t) => !have.has(t.name))
      .map((t) => typeInUnits({ ...t, id: newId(), items: t.items.map((it) => ({ ...it, id: newId() })) }, from.units, p.units));
    if (!types.length) {
      setToast({ text: `This project already has every type in ${from.name}.`, undo: false });
      return;
    }
    if (from.units !== p.units) {
      const ok = await askConfirm(
        `${from.name} measures in ${from.units} units and this project in ${p.units}. Heights, sizes and units convert to ${p.units}; numbers typed into material formulas (like a stud spacing) stay as they are, so check those. Copy the types?`,
        { confirmLabel: 'Copy types' },
      );
      if (!ok) return;
    }
    commit((q) => ({ ...q, types: [...q.types, ...types] }), 'Import types');
    setToast({ text: `Copied ${types.length} type${types.length === 1 ? '' : 's'} from ${from.name}`, undo: true });
  }

  /** The sample projects: drawings (names taken off), their takeoffs and the 3D model Claude built. */
  const SAMPLES = [
    { name: 'Sample project #1: ski lodge', file: 'sample-1-ski-lodge.takeoff', edition: 2, was: [] as string[], load: () => import('./scene3d/sampleLodge') },
    { name: 'Sample project #2: maintenance shop', file: 'sample-2-maintenance-shop.takeoff', edition: 1, was: ['Sample project: maintenance shop'], load: () => import('./scene3d/sample') },
    { name: 'Sample project #3: waterfront restaurant repaint', file: 'sample-3-waterfront-restaurant.takeoff', edition: 1, was: [] as string[], load: () => import('./scene3d/sampleHarbour') },
    { name: 'Sample project #4: residential units', file: 'sample-4-residential-units.takeoff', edition: 1, was: [] as string[], load: () => import('./scene3d/sampleResidential') },
  ];
  /** Opens a sample project: the full one (drawings, takeoffs, 3D) in the desktop app, else just its 3D model. */
  async function openSampleModel(n: 1 | 2 | 3 | 4 = 1) {
    const sample = SAMPLES[n - 1];
    setBusy('Opening the sample project…');
    try {
      // Opened before: open that one again rather than making another (the full one if there is one).
      const list = (await listProjects()).filter((x) => x.name === sample.name || sample.was.includes(x.name));
      const opened = (await Promise.all(list.map((x) => loadProjectById(x.id)))).filter((p): p is Project => !!p?.sample);
      const full = opened.find((p) => p.docs.length);
      // The full sample (drawings, spec, takeoff, 3D): the desktop app downloads it itself; the web
      // app gets it from its own address (/samples/, passed through from the GitHub release).
      const web = typeof location !== 'undefined' && /^https?:$/.test(location.protocol);
      const fetchSample = desktopApi?.fetchSample
        ? (f: string) => desktopApi!.fetchSample!(f)
        : web
          ? async (f: string) => {
              const r = await fetch(`${import.meta.env.BASE_URL}samples/${f}`);
              if (!r.ok) throw new Error(`HTTP ${r.status}`);
              return r.arrayBuffer();
            }
          : null;
      // A sample that isn't published as a download: its 3D copy, opened again rather than made anew.
      const missing = MISSING_SAMPLES.has(sample.file);
      // A newer edition published (the addenda added, say): downloaded in place of the copy kept.
      const stale = full && fetchSample && !missing && (full.sampleEdition ?? 1) < sample.edition ? full : undefined;
      const existing = (stale ? undefined : full) ?? (fetchSample && !missing ? undefined : opened.find((p) => p.scene3d));
      // The app's own copy of the sample's 3D model, when newer than the one saved (site works added, say).
      const freshen = async (p: Project) => {
        const { default: model } = await sample.load();
        if ((model.updated ?? '') > (p.scene3d?.updated ?? '')) commit((q) => ({ ...q, scene3d: model }), 'Update the sample 3D model');
      };
      if (existing) {
        await switchProject(existing.id!);
        if (existing.name !== sample.name) commit((p) => ({ ...p, name: sample.name }), 'Rename project');
        await freshen(existing);
        setView('build');
        return;
      }
      if (fetchSample) {
        setBusy('Downloading the sample project: drawings, spec, takeoff and 3D model…');
        const got = await fetchSample(sample.file).catch(() => null);
        if (got) {
          let last: Project | null = null;
          // Not a project file (a page in its place, say): treated as not published.
          await readProjectFiles(got, async (o) => {
            o.project = { ...o.project, name: sample.name, sample: true, sampleEdition: sample.edition };
            for (const [id, data] of o.pdfs) await savePdf(id, data);
            await saveProject(o.project);
            if (o.project.id) await saveActivity(o.project.id, o.activity);
            last = o.project;
          }).catch(() => undefined);
          // A 3D-only copy from an older version steps aside for the full one.
          for (const p of opened) if (!p.docs.length && !p.measurements.length) await saveProject({ ...p, name: `${sample.name} (3D only)` });
          // The older edition is kept, renamed, so nothing done in it is lost.
          if (last && stale) await saveProject({ ...stale, name: `${sample.name} (previous edition)` });
          if (last) {
            await openProjectState(last);
            await freshen(last);
            setView('build');
            return;
          }
        }
        MISSING_SAMPLES.add(sample.file);
        const copy = opened.find((p) => p.scene3d);
        if (copy) {
          await switchProject(copy.id!);
          await freshen(copy);
          setView('build');
          return;
        }
        setToast({ text: 'The full sample could not be downloaded, so this is its 3D model only.', undo: false });
      }
      const { default: model } = await sample.load();
      await createProjectNamed(sample.name, 'metric');
      commit((p) => ({ ...p, sample: true, scene3d: model }), 'Sample project');
      setView('build');
    } catch (e) {
      setToast({ text: `Something went wrong: ${e instanceof Error ? e.message : String(e)}`, undo: false });
    } finally {
      setBusy(null);
    }
  }

  /** Adds a small generated floor plan to try the tools on. */
  async function openSample() {
    setBusy('Drawing the sample plan…');
    try {
      const { samplePlanPdf } = await import('./samplePlan');
      const bytes = await samplePlanPdf(project!.units);
      // The sample comes with a few starter types to try the tools with.
      if (project!.name === 'Untitled project' && !project!.sheets.length)
        commit((p) => ({ ...p, name: 'Sample project', types: p.types.length ? p.types : defaultTypes(p.units) }), 'Rename project');
      await upload([new File([bytes as BlobPart], 'Sample floor plan.pdf', { type: 'application/pdf' })]);
    } catch (e) {
      setBusy(null);
      setToast({ text: `Something went wrong: ${e instanceof Error ? e.message : String(e)}`, undo: false });
    }
  }

  /** Counts every place the searched text is drawn exactly (a fixture or equipment tag) as one count type. */
  async function countTextTags() {
    const tag = sheetFilter.trim();
    const name = await askText(`Count the ${exactTags} “${tag}” tags as`, { initial: tag.toUpperCase(), hint: 'A new count type, with one count at each tag on every sheet.' });
    if (!name?.trim()) return;
    const p = projectRef.current!;
    const type: TakeoffType = {
      id: newId(),
      name: name.trim(),
      color: PALETTE[p.types.length % PALETTE.length],
      kind: 'count',
      height: p.units === 'metric' ? 3 : 10,
      division: guessDivision(name),
      items: [{ id: newId(), name: name.trim(), unit: 'ea', formula: 'N' }],
    };
    const added = exactHits.map(({ sheetId, t }) => ({ id: newId(), sheetId, typeId: type.id, points: [[t.cx, t.cy]] as Pt[], holes: [] }));
    commit((q) => ({ ...q, types: [...q.types, type], measurements: [...q.measurements, ...added] }), 'Count tags');
    setActiveTypeId(type.id);
    const sheets = new Set(added.map((m) => m.sheetId)).size;
    setToast({ text: `Counted ${added.length} ${type.name} on ${sheets} sheet${sheets === 1 ? '' : 's'}`, undo: true });
  }

  /** Sets how many times a sheet's takeoffs count: a typical floor drawn once for several floors. */
  async function setRepeat(s: Sheet) {
    const answer = await askText(`How many floors does ${s.name} stand for?`, {
      initial: String(s.repeat ?? 1),
      hint: 'Its takeoffs count this many times in the quantities and the export. 1 counts it once.',
    });
    if (answer === null) return;
    const n = Math.floor(Number(answer));
    if (!Number.isFinite(n) || n < 1 || n > 999) {
      setToast({ text: 'Enter a whole number from 1 to 999.', undo: false });
      return;
    }
    if (n === (s.repeat ?? 1)) return;
    updateSheet(s.id, { repeat: n > 1 ? n : undefined }, n > 1 ? `Count ${s.name} ×${n}` : `Count ${s.name} once`);
  }

  /** The drawings with takeoffs drawn over them, as one PDF with a summary page. */
  async function exportMarkup() {
    setBusy('Building the marked-up PDF…');
    try {
      const { markupPdf } = await import('./markupPdf');
      const { bytes, sheets, missing } = await markupPdf(projectRef.current!, {
        loadBytes: loadPdf,
        transformOf: async (s) => (await pdfsRef.current.get(s.docId)?.getPage(s.page))?.getViewport({ scale: 1 }).transform,
        renderJpeg: async (s) => {
          const pg = await pdfsRef.current.get(s.docId)?.getPage(s.page);
          if (!pg) return undefined;
          const base = pg.getViewport({ scale: 1 });
          const scale = Math.min(3, 5000 / Math.max(base.width, base.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.ceil(base.width * scale);
          canvas.height = Math.ceil(base.height * scale);
          const ctx = canvas.getContext('2d')!;
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await pg.render({ canvas, viewport: pg.getViewport({ scale }) }).promise;
          const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.85));
          return blob ? new Uint8Array(await blob.arrayBuffer()) : undefined;
        },
      });
      if (!sheets) {
        setToast({ text: 'The drawings for these takeoffs are not on this computer.', undo: false });
        return;
      }
      const filename = `${project!.name.replace(/[^\w\- ]+/g, '').trim() || 'takeoff'} - marked up.pdf`;
      if ((await saveOutput(filename, new Blob([bytes as BlobPart], { type: 'application/pdf' }))) === 'failed') {
        setToast({ text: 'The PDF could not be saved.', undo: false });
      } else if (missing.length) {
        setToast({ text: `Saved ${sheets} sheets. Left out (drawings missing): ${missing.join(', ')}`, undo: false });
      }
    } catch (e) {
      setToast({ text: `Something went wrong: ${e instanceof Error ? e.message : String(e)}`, undo: false });
    } finally {
      setBusy(null);
    }
  }

  function addType() {
    const type: TakeoffType = {
      id: newId(),
      name: 'New takeoff type',
      color: PALETTE[project!.types.length % PALETTE.length],
      kind: 'area',
      // No height until one is entered (only wall areas need it).
      height: 0,
      items: [],
    };
    commit((p) => ({ ...p, types: [...p.types, type] }), 'New type');
    setEditingTypeId(type.id);
  }

  /**
   * Shows or hides types' takeoffs on the drawing. A view setting, not an edit: kept with
   * the project but out of undo (an undo leaves what is shown alone).
   */
  function setHidden(typeIds: string[], hidden: boolean) {
    const prev = projectRef.current;
    if (!prev) return;
    const ids = new Set(typeIds);
    const next = { ...prev, types: prev.types.map((t) => (ids.has(t.id) ? { ...t, hidden: hidden || undefined } : t)) };
    projectRef.current = next;
    setProject(next);
    if (hidden) {
      const gone = new Set(next.measurements.filter((m) => ids.has(m.typeId)).map((m) => m.id));
      if (selectedId && gone.has(selectedId)) setSelectedId(null);
      setMultiIds((cur) => cur.filter((id) => !gone.has(id)));
    }
  }

  /** Option/Alt-click on an eye: only this type (or group) shown; again shows everything. */
  function soloTypes(typeIds: string[]) {
    const ids = new Set(typeIds);
    const alreadySolo = project!.types.every((t) => ids.has(t.id) === !t.hidden);
    if (alreadySolo) setHidden(project!.types.map((t) => t.id), false);
    else {
      setHidden(project!.types.filter((t) => !ids.has(t.id)).map((t) => t.id), true);
      setHidden(typeIds, false);
    }
  }

  async function newGroup(withTypes: string[] = []): Promise<string | null> {
    const name = await askText('New group', { hint: 'e.g. Phase 2, Drywall, Level 1' });
    if (!name?.trim()) return null;
    const id = newId();
    const ids = new Set(withTypes);
    commit(
      (p) => ({ ...p, groups: [...(p.groups ?? []), { id, name: name.trim() }], types: p.types.map((t) => (ids.has(t.id) ? { ...t, groupId: id } : t)) }),
      'New group',
    );
    return id;
  }

  async function renameGroup(id: string) {
    const g = project!.groups?.find((x) => x.id === id);
    if (!g) return;
    const name = await askText('Rename group', { initial: g.name });
    if (name?.trim()) commit((p) => ({ ...p, groups: (p.groups ?? []).map((x) => (x.id === id ? { ...x, name: name.trim() } : x)) }), 'Rename group');
  }

  /** Removes a group; its types stay, ungrouped. */
  function deleteGroup(id: string) {
    const g = project!.groups?.find((x) => x.id === id);
    commit(
      (p) => ({ ...p, groups: (p.groups ?? []).filter((x) => x.id !== id), types: p.types.map((t) => (t.groupId === id ? { ...t, groupId: undefined } : t)) }),
      'Delete group',
    );
    setToast({ text: `Removed the group ${g?.name ?? ''}; its types are kept, ungrouped`, undo: true });
  }

  /** Renames a division on every type in it; naming it as another division merges the two. */
  async function renameDivision(from: string) {
    const name = await askText('Rename division', { initial: from, hint: `Every type in ${from || 'no division'} moves to this division; naming an existing one merges them.` });
    if (name === null) return;
    const to = name.trim() || undefined;
    if ((to ?? '') === from) return;
    commit((p) => ({ ...p, types: p.types.map((t) => ((t.division?.trim() || '') === from ? { ...t, division: to } : t)) }), 'Rename division');
  }

  function moveToGroup(typeId: string, groupId: string | undefined) {
    const t = project!.types.find((x) => x.id === typeId);
    // In the by-division view, dropping a type on a division files it in that division.
    if (groupId?.startsWith('div:')) {
      const division = groupId.slice(4) || undefined;
      if (!t || (t.division ?? undefined) === division) return;
      commit((p) => ({ ...p, types: p.types.map((x) => (x.id === typeId ? { ...x, division } : x)) }), 'Move to division');
      return;
    }
    if (!t || (t.groupId ?? undefined) === groupId) return;
    commit((p) => ({ ...p, types: p.types.map((x) => (x.id === typeId ? { ...x, groupId } : x)) }), 'Move to group');
  }

  function deleteType(typeId: string) {
    const type = project!.types.find((t) => t.id === typeId);
    const count = project!.measurements.filter((m) => m.typeId === typeId).length;
    commit(
      (p) => ({
        ...p,
        types: p.types.filter((t) => t.id !== typeId),
        measurements: p.measurements
          .filter((m) => m.typeId !== typeId)
          .map((m) =>
            m.finishes && Object.values(m.finishes).includes(typeId)
              ? { ...m, finishes: Object.fromEntries(Object.entries(m.finishes).filter(([, id]) => id !== typeId)) }
              : m,
          ),
      }),
      'Delete type',
    );
    if (editingTypeId === typeId) setEditingTypeId(null);
    if (activeTypeId === typeId) setActiveTypeId(null);
    setToast({ text: `Deleted ${type?.name.split(' – ')[0] ?? 'type'}${count ? ` and ${count} takeoff${count === 1 ? '' : 's'}` : ''}`, undo: true });
  }

  /** Measures the drawn line under a click, as the active length type. */
  async function traceAt(at: Pt, reach: number) {
    if (!page || !sheet || activeType?.kind !== 'linear') return;
    let line: Pt[] | null;
    try {
      line = traceLine(await segmentsOf(page), at, reach);
    } catch (e) {
      setToast({ text: `Couldn’t read this sheet’s linework: ${e instanceof Error ? e.message : String(e)}`, undo: false });
      return;
    }
    if (!line) {
      setToast({ text: 'No line there. Click right on a drawn line.', undo: false });
      return;
    }
    const m = { id: newId(), sheetId: sheet.id, typeId: activeType.id, points: line, holes: [] };
    commit((p) => ({ ...p, measurements: [...p.measurements, ...withPartners(m)] }), 'Trace line');
    setSelectedId(m.id);
    setToast({ text: 'Traced the line', undo: true, action: { label: 'Every line like this', run: () => void measureAllLike(at, reach, m.id) } });
  }

  /** How far a point is from the segment a–b. */
  function distToSegment([px, py]: Pt, a: Pt, b: Pt): number {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(px - (a[0] + t * dx), py - (a[1] + t * dy));
  }

  /**
   * Measures every line on the sheet drawn in the same pen and ink as the one under the click
   * (a whole sprinkler pipe network), as the active length type, leaving out the symbols drawn in
   * that pen and the title block. `replace` is a traced line it takes the place of.
   */
  async function measureAllLike(at: Pt, reach: number, replace?: string) {
    if (!page || !sheet) return;
    const type = projectRef.current!.types.find((t) => t.id === activeTypeId);
    if (type?.kind !== 'linear') return;
    setBusy('Measuring every line like this…');
    try {
      await new Promise((r) => setTimeout(r, 30));
      const [segs, texts] = await Promise.all([segmentsOf(page), sheetTexts(sheet)]);
      const block = titleBlockBox(texts, sheet.width, sheet.height);
      const runs = linesLike(segs, at, reach, sheet, block ? [block] : []);
      if (!runs?.length) {
        setToast({ text: 'No line there. Click right on a drawn line.', undo: false });
        return;
      }
      // Lines already measured as this type on the sheet are left alone.
      const mine = projectRef.current!.measurements.filter((m) => m.sheetId === sheet.id && m.typeId === type.id && m.id !== replace && m.points.length >= 2);
      const onMine = (p: Pt) => mine.some((m) => m.points.some((q, i) => i > 0 && distToSegment(p, m.points[i - 1], q) < 0.5));
      const mid = (r: Pt[]): Pt => [(r[0][0] + r[1][0]) / 2, (r[0][1] + r[1][1]) / 2];
      const fresh = runs.filter((r) => !onMine(mid(r)));
      const added = fresh.map((points) => ({ id: newId(), sheetId: sheet.id, typeId: type.id, points, holes: [] }));
      commit((p) => ({ ...p, measurements: [...p.measurements.filter((m) => m.id !== replace), ...added] }), 'Measure every line like this');
      setSelectedId(null);
      const total = added.reduce((n, m) => n + polylineLength(m.points), 0);
      const metres = sheet.metersPerPoint ? ` · ${formatQty(toLength(total * sheet.metersPerPoint, projectRef.current!.units))} ${lengthUnit(projectRef.current!.units)}` : '';
      setToast({ text: `Measured ${added.length} run${added.length === 1 ? '' : 's'} of ${type.name.split(' – ')[0]}${metres}`, undo: true });
    } catch (e) {
      setToast({ text: `Something went wrong: ${e instanceof Error ? e.message : String(e)}`, undo: false });
    } finally {
      setBusy(null);
    }
  }

  /** Turns the links on, reading the set into its graph first when it is not read yet. */
  async function openLinks(rebuild = false, quiet = false): Promise<DrawingGraph | null> {
    const p = projectRef.current;
    if (!p?.sheets.length) return null;
    setLinksOn(true);
    const key = p.sheets.filter((s) => !s.superseded).map((s) => s.id).join(',');
    const had = graphRef.current;
    if (!rebuild && had?.key === key) return had.graph;
    if (graphBuilding.current) return had?.graph ?? null;
    graphBuilding.current = true;
    // Read once per set on this computer: the links come straight back the next time.
    const stored = `graph:${GRAPH_VERSION}:${p.id}:${hashKey(key)}`;
    if (!rebuild) {
      const kept = await idbGet<DrawingGraph>(stored).catch(() => undefined);
      if (kept && projectRef.current?.id === p.id) {
        setGraphState({ graph: kept, key });
        graphRef.current = { graph: kept, key };
        graphBuilding.current = false;
        return kept;
      }
    }
    if (!quiet) setBusy('Linking the drawings: reading the set…');
    try {
      let g = await buildGraph(p.sheets, setAccess());
      let at = key;
      // Drawings still coming in while it read: read the set as it is now.
      for (let n = 0; n < 3; n++) {
        const q = projectRef.current!;
        const now = q.sheets.filter((s) => !s.superseded).map((s) => s.id).join(',');
        if (now === at) break;
        at = now;
        g = await buildGraph(q.sheets, setAccess());
      }
      setGraphState({ graph: g, key: at });
      graphRef.current = { graph: g, key: at };
      if (at === key) void idbSet(stored, g).catch(() => undefined);
      const n = Object.values(g.links).reduce((k, ls) => k + ls.filter((l) => l.kind !== 'definition').length, 0);
      if (!quiet) setToast({
        text: n ? `Linked ${n} references across ${g.sheets.length} sheets. Click a bubble, a note, a tag or a schedule row to follow it.` : 'No references found in this set’s text. A scanned set has no text to read.',
        undo: false,
      });
      return g;
    } catch (e) {
      setLinksOn(false);
      if (!quiet) setToast({ text: `Could not link the drawings: ${e instanceof Error ? e.message : String(e)}`, undo: false });
      return null;
    } finally {
      graphBuilding.current = false;
      if (!quiet) setBusy(null);
    }
  }

  /** Brings a place into view (its sheet opened, the spot zoomed to and flashed); `from` is remembered for Back. */
  function goTo(place: Place, from?: { sheetId: string; box: Box }) {
    const s = projectRef.current?.sheets.find((x) => x.id === place.sheetId);
    if (!s) return;
    if (from) {
      navBack.current.push(from);
      navFwd.current = [];
      setNavTick((n) => n + 1);
    }
    const whole = place.box[2] - place.box[0] >= s.width * 0.9 && place.box[3] - place.box[1] >= s.height * 0.9;
    const box: Box = whole ? [0, 0, s.width, s.height] : [place.box[0] - 120, place.box[1] - 80, place.box[2] + 120, place.box[3] + 80];
    navHere.current = { sheetId: s.id, box: whole ? box : place.box };
    if (s.id !== sheetId) setSheetId(s.id);
    setFocus({ box, n: Date.now() });
    if (!whole) setFlash({ sheetId: s.id, box: place.mark ?? place.box, n: Date.now() });
  }

  /** Follows a link (or a search hit): to its one place, or to the first of its places, the rest a step away. */
  function follow(to: Place[], label: string, entry?: Entry, fromBox?: Box, detail?: string) {
    if (!to.length) return;
    const here = sheet ? { sheetId: sheet.id, box: fromBox ?? navHere.current?.box ?? ([0, 0, sheet.width, sheet.height] as Box) } : undefined;
    setTrail({ label, to, i: 0, entry, detail });
    goTo(to[0], here);
  }

  function followLink(l: Link) {
    const e = l.kind === 'tag' || l.kind === 'definition' ? graphByKey.get(l.node) : undefined;
    follow(l.to, l.label, e, l.box, l.kind === 'note' ? l.detail : undefined);
  }

  function navigate(dir: 'back' | 'forward') {
    const from = dir === 'back' ? navBack.current : navFwd.current;
    const to = dir === 'back' ? navFwd.current : navBack.current;
    const p = from.pop();
    if (!p) return;
    if (sheet) to.push({ sheetId: sheet.id, box: navHere.current?.sheetId === sheet.id ? navHere.current.box : [0, 0, sheet.width, sheet.height] });
    setNavTick((n) => n + 1);
    goTo({ sheetId: p.sheetId, box: p.box });
  }

  /** The open drawings, as the automations read them. `keepOpen`: the open sheet's linework is kept for the tools. */
  function setAccess(keepOpen = false): SetAccess {
    return {
      page: async (s) => (await pdfsRef.current.get(s.docId)?.getPage(s.page)) ?? null,
      texts: sheetTexts,
      segments: async (s) => {
        const pg = await pdfsRef.current.get(s.docId)?.getPage(s.page);
        return pg ? (keepOpen && s.id === sheet?.id ? segmentsOf(pg) : segmentsOnce(pg)) : null;
      },
      layers: async (s) => {
        const d = pdfsRef.current.get(s.docId);
        return d ? layerNames(d) : new Map();
      },
      progress: (t) => setBusy(t),
    };
  }

  /** Runs a whole-set automation and adds what it found as one change. */
  async function runAutomation(label: string, run: () => Promise<Automation>) {
    let r: Automation;
    try {
      r = await run();
    } catch (e) {
      setToast({ text: `Something went wrong: ${e instanceof Error ? e.message : String(e)}`, undo: false });
      return;
    } finally {
      setBusy(null);
    }
    if (!r.apply) {
      setToast({ text: r.message, undo: false });
      return;
    }
    commit(r.apply, label);
    setToast({ text: r.message, undo: true });
  }

  /**
   * Takes off the whole set in one go: every tool on every sheet it belongs on (see
   * `src/automate/wholeSet.ts`), added as one change, then the review and RFIs. Resolves to the
   * report's text (the AI tools return it).
   */
  async function takeOffEverything(watch = false): Promise<string> {
    const p = projectRef.current!;
    if (!p.sheets.length) throw new Error('Add the drawings first.');
    setBusy('Whole set: reading the sheets…');
    let committed = false;
    try {
      const r = await takeOffWholeSet(
        p,
        { ...setAccess(), doc: (s) => pdfsRef.current.get(s.docId), docs: () => [...pdfsRef.current.values()] },
        {
          maxOpening,
          progress: (t) => setBusy(t),
          show: (id) => setSheetId(id),
          // Each tool's takeoffs drawn as they come (shown only: the run is one change at the end).
          preview: (q) => {
            previewing.current = true;
            setProject(q);
          },
          pace: watch ? 1800 : 0,
        },
      );
      const added = r.project.measurements.length - p.measurements.length;
      previewing.current = false;
      if (r.project !== p) commit(() => r.project, 'Take off the whole set');
      committed = true;
      const text = reviewText(p.name, r);
      const rfis = r.review
        .filter((x) => x.kind === 'rfi')
        .map((x, i) => `${i + 1}. ${x.text}`)
        .join('\n');
      await saveToProject(`${p.name.replace(/[^\w\- ]+/g, '').trim() || 'takeoff'} - review and RFIs.txt`, new Blob([text], { type: 'text/plain' })).catch(() => null);
      setWholeSetReport({ text: `Added ${added} takeoffs.\n\n${text}`, rfis });
      // Watching: the report shows a few seconds, then the sheets again.
      if (watch) window.setTimeout(() => setWholeSetReport(null), 7000);
      return `Added ${added} takeoffs.\n\n${text}`;
    } finally {
      // A run that stopped part way: back to the project as it was.
      previewing.current = false;
      if (!committed && projectRef.current) setProject(projectRef.current);
      setBusy(null);
    }
  }

  /** Fire sprinklers on every sprinkler plan (see `src/automate/sprinklers.ts`). */
  const automateSprinklers = () => runAutomation('Fire sprinklers', () => sprinklerTakeoff(projectRef.current!, setAccess(), sheet));

  /** Window type tags on every floor plan, or the elevations (see `src/automate/windows.ts`). */
  const automateWindows = () => runAutomation('Window tags', () => windowTakeoff(projectRef.current!, setAccess()));

  /** Ceilings on every reflected ceiling plan (see `src/automate/ceilings.ts`). */
  const automateCeilings = () => runAutomation('Ceilings', () => ceilingTakeoff(projectRef.current!, setAccess(), sheet));

  /** Counts every copy of the symbol in the box, as the active count type. */
  async function countSymbols(box: [number, number, number, number]) {
    if (!page || !sheet || activeType?.kind !== 'count') return;
    setBusy('Looking for this symbol…');
    try {
      await new Promise((r) => setTimeout(r, 30));
      const segs = await segmentsOf(page);
      const sample = sampleSymbol(segs, box);
      const found = sample ? matchSymbol(sample, segs) : [];
      if (!sample || !found.length) {
        setToast({ text: 'Nothing to match in that box. Drag it tightly around one symbol’s linework.', undo: false });
        return;
      }
      // Copies already counted as this type are left alone.
      const span = Math.max(Math.abs(box[2] - box[0]), Math.abs(box[3] - box[1]));
      const counted = project!.measurements.filter((m) => m.sheetId === sheet.id && m.typeId === activeType.id).map((m) => m.points[0]);
      const fresh = found.filter((f) => !counted.some((p) => Math.hypot(p[0] - f.at[0], p[1] - f.at[1]) < span / 2));
      if (!fresh.length) {
        setToast({ text: `All ${found.length} copies of this symbol are already counted.`, undo: false });
        return;
      }
      const added = fresh.map((f) => ({ id: newId(), sheetId: sheet.id, typeId: activeType.id, points: [f.at], holes: [] }));
      commit((p) => ({ ...p, measurements: [...p.measurements, ...added.flatMap(withPartners)] }), 'Count symbols');
      const typeId = activeType.id;
      setToast({
        text: `Counted ${added.length} ${activeType.name.split(' – ')[0]}${found.length > added.length ? ` (${found.length - added.length} already counted)` : ''}`,
        undo: true,
        action: project!.sheets.length > 1 ? { label: 'Count on all sheets', run: () => void countEverywhere([{ sample, typeId }], sheet.id) } : undefined,
      });
    } catch (e) {
      setToast({ text: `Something went wrong: ${e instanceof Error ? e.message : String(e)}`, undo: false });
      return;
    } finally {
      setBusy(null);
    }
  }

  /**
   * Count symbols, with nothing marked: every legend in the set is found and each line drawn with
   * a symbol counted on the sheets that legend is for (or, given a clicked symbol, that one on
   * every sheet at its scale). The counts are shown before anything is added.
   */
  async function automateSymbols(picked?: { at: Pt; reach: number }) {
    if (picked && !sheet) return;
    try {
      const r = await tallySymbols(projectRef.current!, setAccess(true), picked && sheet ? { sheet, at: picked.at } : undefined);
      if (r.tallies.length) setSymbolTallies(r.tallies);
      else if (r.message) setToast({ text: r.message, undo: false, action: !picked && page ? { label: 'Click a symbol', run: startSymbolPick } : undefined });
    } catch (e) {
      setToast({ text: `Something went wrong: ${e instanceof Error ? e.message : String(e)}`, undo: false });
    } finally {
      setBusy(null);
    }
  }

  function startSymbolPick() {
    setSymbolTallies(null);
    setLegendPick(false);
    setNumberPick(null);
    setTool('symbol');
    setSymbolPick(true);
    setToast({ text: 'Click a symbol on the sheet: it is counted on every sheet.', undo: false });
  }

  /** A click with the Symbols tool: the symbol under it, on this sheet as the active count type, or across the set. */
  async function pickSymbolAt(at: Pt, reach: number) {
    if (numberPick || legendPick || !page) return;
    if (symbolPick || activeType?.kind !== 'count') {
      setSymbolPick(false);
      setTool('select');
      void automateSymbols({ at, reach });
      return;
    }
    const box = symbolBoxAt(visibleInk(await segmentsOf(page)), at, 60, reach);
    if (!box) {
      setToast({ text: 'No symbol there. Click right on its linework, or drag a box round it.', undo: false });
      return;
    }
    void countSymbols([box[0] - 0.5, box[1] - 0.5, box[2] + 0.5, box[3] + 0.5]);
  }

  /** Adds the symbols chosen as count types (a type of that name already there gets its symbol count replaced). */
  function addSymbolTypes(choices: SymbolChoice[]) {
    const r = symbolTakeoff(projectRef.current!, choices);
    commit(r.apply!, 'Count symbols');
    setActiveTypeId(r.typeIds[0]);
    setToast({ text: r.message, undo: true });
  }

  /** Reads the legend boxed on the sheet into rows for the legend dialog. */
  /** Starts marking where the sheet number (or title) sits in the title block. */
  /** Sets which building a drawing set is for: its quantities are grouped under that name. */
  async function setDocBuilding(docId: string) {
    const d = projectRef.current!.docs.find((x) => x.id === docId);
    if (!d) return;
    const name = await askText('Label for this file', { initial: buildingOfDoc(d), hint: 'Quantities can be grouped by file. Leave it blank to use the file name.' });
    if (name === null) return;
    const building = name.trim() && name.trim() !== fileLabel(d.name) ? name.trim() : undefined;
    commit((p) => ({ ...p, docs: p.docs.map((x) => (x.id === docId ? { ...x, building } : x)) }), 'Label file');
  }

  /** Names every sheet from its title block: its sheet number, with the drawing title beside it. */
  async function autoNameSheets() {
    const sheets = projectRef.current!.sheets;
    const named = new Map<string, { name: string; title?: string }>();
    try {
      for (const [i, s] of sheets.entries()) {
        setBusy(`Reading title blocks: ${i + 1} of ${sheets.length}`);
        const read = readTitleBlock(await sheetTexts(s), s.width, s.height);
        if (read.number && (read.number !== s.name || (read.title ?? s.title) !== s.title)) named.set(s.id, { name: read.number, ...(read.title ? { title: read.title } : {}) });
      }
    } finally {
      setBusy(null);
    }
    const unread = sheets.filter((s) => !named.has(s.id) && /^Page \d+$/.test(s.name)).length;
    const byHand = page ? { label: 'Mark it by hand', run: () => startNumberPick('number') } : undefined;
    if (!named.size) {
      setToast({ text: unread ? `No title block could be read on ${unread} sheet${unread === 1 ? '' : 's'}.` : 'Every sheet already carries its title block name.', undo: false, action: byHand });
      return;
    }
    commit((p) => ({ ...p, sheets: p.sheets.map((s) => (named.has(s.id) ? { ...s, ...named.get(s.id)! } : s)) }), 'Name sheets');
    setToast({
      text: `Named ${named.size} sheet${named.size === 1 ? '' : 's'} from their title blocks${unread ? ` · ${unread} without one` : ''}`,
      undo: true,
      action: byHand,
    });
  }

  function startNumberPick(kind: 'number' | 'title') {
    if (!page) return;
    if (kind === 'number') numberBoxes.current = {};
    setLegendPick(false);
    setNumberPick(kind);
    setSelectedId(null);
    setTool('symbol');
  }

  /** The text on a sheet, read once and kept (the search uses the same cache). */
  async function sheetTexts(s: Sheet): Promise<PageText[]> {
    const key = `${s.docId}:${s.page}`;
    const cached = textCache.current.get(key);
    if (cached) return cached;
    const pg = await pdfsRef.current
      .get(s.docId)
      ?.getPage(s.page)
      .catch(() => null);
    const texts = pg ? await pageTexts(pg).catch(() => []) : [];
    if (pg) textCache.current.set(key, texts);
    return texts;
  }

  /** The box just marked: remember the spot, then read that spot on every sheet. */
  async function readNumberBox(box: Box) {
    const kind = numberPickRef.current;
    if (!kind || !sheet) return;
    numberBoxes.current[kind] = relativeBox(box, sheet.width, sheet.height);
    setNumberPick(null);
    setTool('select');
    const { number, title } = numberBoxes.current;
    const sheets = projectRef.current!.sheets;
    const rows: SheetNumberRow[] = [];
    try {
      for (let i = 0; i < sheets.length; i++) {
        const s = sheets[i];
        setBusy(`Reading sheet numbers: ${i + 1} of ${sheets.length}`);
        const texts = await sheetTexts(s);
        rows.push({
          sheetId: s.id,
          current: s.name,
          number: number ? readNumber(linesIn(texts, onSheet(number, s.width, s.height))) : '',
          ...(title ? { title: readTitle(linesIn(texts, onSheet(title, s.width, s.height))) } : {}),
        });
      }
    } finally {
      setBusy(null);
    }
    setSheetNumbers({ rows, hasTitle: !!title });
  }

  async function readLegendBox(box: [number, number, number, number]) {
    if (!page || !sheet) return;
    setLegendPick(false);
    setTool('select');
    setBusy('Reading the legend…');
    try {
      await new Promise((r) => setTimeout(r, 30));
      const [texts, segs] = await Promise.all([pageTexts(page), segmentsOf(page)]);
      const rows = await readLegendAsync(texts, segs, box, (i, n) => setBusy(`Reading the legend… symbol ${i + 1} of ${n}`));
      // Hatch swatches: the areas hatched the same way (the walls need the sheet's scale).
      if (sheet.metersPerPoint && rows.some((r) => r.kind === 'area')) {
        setBusy('Reading the legend… hatches');
        await new Promise((r) => setTimeout(r, 0));
        findLegendAreas(rows, segs, box, sheet.width, sheet.height, sheet.metersPerPoint);
        // Each area takes the name of the room tagged in it, as Rooms does.
        const tags = findRoomLabels(texts, segs);
        for (const r of rows)
          for (const a of r.areas ?? []) {
            const inside = tags.filter((l) => pointInRing(l.at, a.points));
            if (inside.length) a.label = inside.map((l) => `${l.number}${l.name ? ` ${l.name}` : ''}`).join(' / ');
          }
      }
      if (!rows.length) {
        setToast({ text: 'No legend lines in that box. Box the symbols together with their labels.', undo: false });
        return;
      }
      setLegend({ sheetId: sheet.id, rows });
      setAiDialog('legend');
    } catch (e) {
      setToast({ text: `Something went wrong: ${e instanceof Error ? e.message : String(e)}`, undo: false });
    } finally {
      setBusy(null);
    }
  }

  /** Adds the legend lines chosen as types, with the symbols found counted. */
  function addLegendTypes(sheetId: string, choices: LegendChoice[], everywhere = false) {
    const p = projectRef.current!;
    const h = p.units === 'metric' ? 3 : 10;
    const area = p.units === 'metric' ? 'm²' : 'SF';
    const len = p.units === 'metric' ? 'm' : 'ft';
    const types: TakeoffType[] = [];
    const added: Project['measurements'] = [];
    choices.forEach((c, i) => {
      const id = newId();
      const item = c.kind === 'count' ? { name: c.label, unit: 'ea', formula: 'N' } : c.kind === 'area' ? { name: c.label, unit: area, formula: 'A' } : { name: c.label, unit: len, formula: 'L' };
      types.push({
        id,
        name: c.label,
        color: PALETTE[(p.types.length + i) % PALETTE.length],
        kind: c.kind,
        height: c.kind === 'linear' ? 0 : h,
        division: guessDivision(c.label),
        items: [{ id: newId(), ...item }],
      });
      if (c.kind === 'area') {
        for (const a of c.row.areas ?? []) added.push({ id: newId(), sheetId, typeId: id, points: a.points, holes: [], source: 'legend' as const, ...(a.openings ? { openings: a.openings } : {}), ...(a.label ? { label: a.label } : {}) });
        return;
      }
      if (c.kind !== 'count') return;
      const places = c.row.found?.length ? c.row.found.map((f) => f.at) : (c.row.tagged ?? []).map((t) => [t.cx, t.cy] as Pt);
      for (const at of places) added.push({ id: newId(), sheetId, typeId: id, points: [at], holes: [] });
    });
    commit((q) => ({ ...q, types: [...q.types, ...types], measurements: [...q.measurements, ...added] }), 'Legend');
    setActiveTypeId(types[0].id);
    setToast({ text: `Added ${types.length} type${types.length === 1 ? '' : 's'} from the legend${added.length ? ` with ${added.length} takeoff${added.length === 1 ? '' : 's'}` : ''}`, undo: true });
    // Then the legend's symbols on the rest of the set, as their own change.
    const symbols = choices.flatMap((c, n) => (c.kind === 'count' && c.row.sample ? [{ sample: c.row.sample, typeId: types[n].id }] : []));
    if (everywhere && symbols.length) void countEverywhere(symbols, sheetId, `Added ${types.length} type${types.length === 1 ? '' : 's'}. `);
  }

  /**
   * Counts door tags as Doors, each labelled by its number. On every sheet, a door number
   * counts once in its drawing file (enlarged plans repeat tags), on the first sheet it
   * appears (see `src/automate/doors.ts`).
   */
  async function countDoorTags(everywhere = false) {
    if (!page || !sheet) return;
    setBusy('Finding door tags…');
    try {
      const p = projectRef.current!;
      const r = doorTakeoff(p, await findDoorTagsIn(p, setAccess(true), sheet, everywhere), sheet, everywhere);
      if (!r.apply) {
        setToast({ text: r.message, undo: false });
        return;
      }
      commit(r.apply, 'Door tags');
      setToast({
        text: r.message,
        undo: true,
        action: !everywhere && p.sheets.length > 1 ? { label: 'Count on all sheets', run: () => void countDoorTags(true) } : undefined,
      });
    } catch (e) {
      setToast({ text: `Something went wrong: ${e instanceof Error ? e.message : String(e)}`, undo: false });
    } finally {
      setBusy(null);
    }
  }

  /** The superseded revision of the current sheet, if one was kept. */
  const previousRevision = sheet ? ([...(project?.sheets ?? [])].reverse().find((x) => x.name === `${sheet.name} (superseded)`) ?? null) : null;

  /** Shows what changed between the current sheet and its superseded revision. */
  async function compareRevision() {
    if (!page || !sheet || !previousRevision) return;
    setBusy('Comparing with the previous revision…');
    try {
      const oldPage = await pdfs.get(previousRevision.docId)?.getPage(previousRevision.page);
      if (!oldPage) throw new Error('The previous revision’s drawing is not available.');
      const blob = await compareSheets(oldPage, page);
      // A data URL rather than a blob: URL, which hosted pages may not be allowed to show.
      const url = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(r.result as string);
        r.onerror = () => reject(new Error('Could not show the comparison.'));
        r.readAsDataURL(blob);
      });
      setComparison({ url, blob, name: sheet.name });
    } catch (e) {
      setToast({ text: `Something went wrong: ${e instanceof Error ? e.message : String(e)}`, undo: false });
    } finally {
      setBusy(null);
    }
  }

  /**
   * Copies every takeoff on this sheet to another sheet of the same size at the same
   * place on the page: for typical floors drawn on their own sheets. Copies are new
   * takeoffs; the scale of the sheet they land on applies.
   */
  function copyTakeoffsTo(target: Sheet) {
    if (!sheet) return;
    const source = projectRef.current!.measurements.filter((m) => m.sheetId === sheet.id);
    if (!source.length) return;
    const copies = source.map((m) => ({
      ...m,
      id: newId(),
      sheetId: target.id,
      points: m.points.map((pt) => [...pt] as Pt),
      holes: m.holes.map((h) => h.map((pt) => [...pt] as Pt)),
    }));
    commit((p) => ({ ...p, measurements: [...p.measurements, ...copies] }), 'Copy takeoffs');
    setToast({
      text: `Copied ${copies.length} takeoff${copies.length === 1 ? '' : 's'} to ${target.name}${target.metersPerPoint ? '' : ' (set its scale to count them)'}`,
      undo: true,
      action: { label: `Go to ${target.name}`, run: () => setSheetId(target.id) },
    });
  }

  /** Saves the current sheet as a PNG with its takeoffs drawn on and a legend of totals. */
  async function saveSheetImage() {
    if (!page || !sheet) return;
    setBusy('Making the sheet image…');
    try {
      const blob = await sheetImage(page, sheet, project!);
      const name = `${project!.name} - ${sheet.name}`.replace(/[\\/:*?"<>|]+/g, '-');
      if ((await saveOutput(`${name}.png`, blob)) === 'failed') setToast({ text: 'The image could not be saved.', undo: false });
    } catch (e) {
      setToast({ text: `Something went wrong: ${e instanceof Error ? e.message : String(e)}`, undo: false });
    } finally {
      setBusy(null);
    }
  }

  /** Names the sheets drawn without a text layer ("Page 34") from their title blocks, with Claude. */
  async function nameSheetsWithAi() {
    const unnamed = project!.sheets.filter((x) => /^Page \d+$/.test(x.name));
    if (!unnamed.length) return;
    if (!(await canAskClaude())) {
      setToast({ text: 'Reading sheet names needs AI: set it up in AI settings.', undo: false });
      return;
    }
    const names = new Map<string, string>();
    try {
      for (const [i, x] of unnamed.entries()) {
        setBusy(`Reading sheet names… ${i + 1} of ${unnamed.length}`);
        const pg = await pdfsRef.current.get(x.docId)?.getPage(x.page);
        if (!pg) continue;
        const read = await readSheetName(pg);
        if (read.number) names.set(x.id, read.number);
      }
    } catch (e) {
      setToast({ text: describeAiError(e), undo: false });
    } finally {
      setBusy(null);
    }
    if (!names.size) return;
    commit((p) => ({ ...p, sheets: p.sheets.map((x) => (names.has(x.id) ? { ...x, name: names.get(x.id)! } : x)) }), 'Name sheets');
    setToast({ text: `Named ${names.size} sheet${names.size === 1 ? '' : 's'}: ${[...names.values()].join(', ')}`, undo: true });
  }

  /**
   * Whether another sheet is drawn at the source sheet's scale: by its own scale when
   * set, else by what its dimension strings read as (a sheet they can't read counts).
   */
  async function sameScale(other: Sheet, source: Sheet, pg: PDFPageProxy, segs: Segment[]): Promise<boolean> {
    const want = source.metersPerPoint;
    if (!want) return true;
    if (other.metersPerPoint) return Math.abs(other.metersPerPoint / want - 1) <= 0.01;
    const read = checkScale(await pageTexts(pg), segs, project!.units);
    return !read || read.agree < 5 || Math.abs(read.metersPerPoint / want - 1) <= 0.02;
  }

  /** Adds the areas carrying a sampled hatch on every other sheet drawn at that scale, as one change. */
  async function findEverywhere(pattern: Pattern, typeId: string, fromSheet: string) {
    const p = projectRef.current!;
    const type = p.types.find((t) => t.id === typeId);
    const source = p.sheets.find((x) => x.id === fromSheet);
    if (!type || !source) return;
    const added: Project['measurements'] = [];
    const perSheet: string[] = [];
    const centroid = (pts: Pt[]): Pt => [pts.reduce((n, q) => n + q[0], 0) / pts.length, pts.reduce((n, q) => n + q[1], 0) / pts.length];
    try {
      // A hatch is only the same at the same drawing scale.
      const others = p.sheets.filter(
        (x) => x.id !== fromSheet && !x.superseded && !(x.metersPerPoint && source.metersPerPoint && Math.abs(x.metersPerPoint / source.metersPerPoint - 1) > 0.01),
      );
      for (const [i, other] of others.entries()) {
        setBusy(`Looking on every sheet… ${i + 1} of ${others.length}`);
        await new Promise((r) => setTimeout(r, 0));
        const pg = await pdfsRef.current.get(other.docId)?.getPage(other.page);
        if (!pg) continue;
        const segs = await segmentsOnce(pg);
        if (!(await sameScale(other, source, pg, segs))) continue;
        const model = () => buildWallModel(segs, other.metersPerPoint ?? source.metersPerPoint, { maxOpening });
        const own = p.measurements.filter((x) => x.sheetId === other.id && x.typeId === typeId);
        const fresh = findPatternOn(segs, model, pattern, other.width, other.height).areas.filter(
          (a) => !own.some((x) => pointInRing(centroid(a.points), x.points)),
        );
        if (!fresh.length) continue;
        perSheet.push(`${other.name} ${fresh.length}`);
        for (const a of fresh) added.push({ id: newId(), sheetId: other.id, typeId, points: a.points, holes: [], ...(a.openings ? { openings: a.openings } : {}) });
      }
    } catch (e) {
      setToast({ text: `Something went wrong: ${e instanceof Error ? e.message : String(e)}`, undo: false });
      return;
    } finally {
      setBusy(null);
    }
    if (!added.length) {
      setToast({ text: 'No areas with this hatch on the other sheets.', undo: false });
      return;
    }
    // Sheet by sheet, to keep or leave out: a detail sheet with no scale to compare can carry
    // the same hatch for something else (a countertop's stipple).
    const sheetsById = new Map(p.sheets.map((x) => [x.id, x]));
    const rows = [...new Set(added.map((m) => m.sheetId))].map((id) => {
      const x = sheetsById.get(id)!;
      const mine = added.filter((m) => m.sheetId === id);
      const m2 = x.metersPerPoint ? mine.reduce((n, m) => n + Math.abs(ringArea(m.points)) * x.metersPerPoint! ** 2, 0) : null;
      const area = m2 === null ? '' : ` · ${formatQty(p.units === 'metric' ? m2 : m2 / 0.09290304)} ${p.units === 'metric' ? 'm²' : 'SF'}`;
      return {
        sheetId: id,
        name: x.name,
        found: `${mine.length} area${mine.length === 1 ? '' : 's'}${area}`,
        note: x.metersPerPoint ? undefined : 'No scale set: check this sheet is a plan at the same scale.',
      };
    });
    setSheetPick({
      title: `Hatched like this on ${rows.length} other sheet${rows.length === 1 ? '' : 's'}`,
      intro: `Areas with the same hatch as ${type.name}. Untick any sheet where it means something else.`,
      rows,
      onAdd: (ids) => {
        const keep = added.filter((m) => ids.includes(m.sheetId));
        commit((q) => ({ ...q, measurements: [...q.measurements, ...keep] }), 'Find similar');
        setToast({ text: `Added ${keep.length} more areas on ${ids.length} sheet${ids.length === 1 ? '' : 's'}`, undo: true });
      },
    });
  }

  /** Counts a sampled symbol on every other sheet, as one change. */
  async function countEverywhere(symbols: { sample: SymbolSample; typeId: string }[], fromSheet: string, lead = '') {
    const p = projectRef.current!;
    const items = symbols.filter((s) => p.types.some((t) => t.id === s.typeId));
    if (!items.length) return;
    const type = p.types.find((t) => t.id === items[0].typeId)!;
    const added: Project['measurements'] = [];
    const perSheet: string[] = [];
    try {
      const source = p.sheets.find((x) => x.id === fromSheet);
      // A symbol only matches at the scale it was drawn at.
      const others = p.sheets.filter(
        (x) => x.id !== fromSheet && !x.superseded && !(x.metersPerPoint && source?.metersPerPoint && Math.abs(x.metersPerPoint / source.metersPerPoint - 1) > 0.01),
      );
      for (const [i, other] of others.entries()) {
        setBusy(`Counting on every sheet… ${i + 1} of ${others.length}`);
        await new Promise((r) => setTimeout(r, 0));
        const pg = await pdfsRef.current.get(other.docId)?.getPage(other.page);
        if (!pg) continue;
        const segs = await segmentsOnce(pg);
        if (source && !(await sameScale(other, source, pg, segs))) continue;
        let here = 0;
        for (const { sample, typeId } of items) {
          const counted = p.measurements.filter((m) => m.sheetId === other.id && m.typeId === typeId).map((m) => m.points[0]);
          const fresh = matchSymbol(sample, segs).filter(
            (f) => !counted.some((q) => Math.hypot(q[0] - f.at[0], q[1] - f.at[1]) < sample.span / 2),
          );
          here += fresh.length;
          for (const f of fresh) added.push({ id: newId(), sheetId: other.id, typeId, points: [f.at], holes: [] });
        }
        if (here) perSheet.push(`${other.name} ${here}`);
      }
    } catch (e) {
      setToast({ text: `Something went wrong: ${e instanceof Error ? e.message : String(e)}`, undo: false });
      return;
    } finally {
      setBusy(null);
    }
    if (!added.length) {
      setToast({ text: `${lead}No copies of ${items.length > 1 ? 'these symbols' : 'this symbol'} on the other sheets.`, undo: false });
      return;
    }
    commit((q) => ({ ...q, measurements: [...q.measurements, ...added] }), 'Count symbols');
    const what = items.length > 1 ? 'symbols' : type.name.split(' – ')[0];
    setToast({ text: `${lead}Counted ${added.length} more ${what}: ${perSheet.slice(0, 4).join(', ')}${perSheet.length > 4 ? '…' : ''}`, undo: true });
  }

  /** Adds every area on the sheet hatched like the given one, as the same type. */
  async function addSimilar(id: string) {
    const m = project!.measurements.find((x) => x.id === id);
    if (!m || !page || !sheet || m.sheetId !== sheet.id) return;
    setBusy('Looking for areas hatched like this one…');
    try {
      // Let the busy note paint before the sheet-wide search.
      await new Promise((r) => setTimeout(r, 30));
      const [segs, model] = await Promise.all([segmentsOf(page), wallModelFor(page, sheet, maxOpening)]);
      const { pattern, areas, found } = findSimilar(segs, model, m.points, sheet.width, sheet.height);
      if (!pattern) {
        setToast({ text: 'This area has no hatch pattern to match. Pick an area drawn with a hatch (dots, tile grid, lines).', undo: false });
        return;
      }
      // Skip areas already taken off as this type.
      const own = project!.measurements.filter((x) => x.sheetId === sheet.id && x.typeId === m.typeId);
      const centroid = (pts: Pt[]): Pt => [pts.reduce((n, p) => n + p[0], 0) / pts.length, pts.reduce((n, p) => n + p[1], 0) / pts.length];
      const fresh = areas.filter((a) => !own.some((x) => pointInRing(centroid(a.points), x.points)));
      if (!fresh.length) {
        setToast({ text: 'No other areas hatched like this one on this sheet.', undo: false });
        return;
      }
      const added = fresh.map((a) => ({ id: newId(), sheetId: sheet.id, typeId: m.typeId, points: a.points, holes: [], ...(a.openings ? { openings: a.openings } : {}) }));
      commit((p) => ({ ...p, measurements: [...p.measurements, ...added] }), 'Find similar');
      const typeId = m.typeId;
      setToast({
        text: `Added ${added.length} area${added.length === 1 ? '' : 's'} hatched like this one`,
        undo: true,
        action: found && project!.sheets.length > 1 ? { label: 'Find on all sheets', run: () => void findEverywhere(found, typeId, sheet.id) } : undefined,
      });
    } catch (e) {
      setToast({ text: `Something went wrong: ${e instanceof Error ? e.message : String(e)}`, undo: false });
      return;
    } finally {
      setBusy(null);
    }
  }

  function deleteMeasurements(ids: string[]) {
    if (!ids.length) return;
    const gone = new Set(ids);
    commit((p) => ({ ...p, measurements: p.measurements.filter((m) => !gone.has(m.id)) }), 'Delete');
    if (selectedId && gone.has(selectedId)) setSelectedId(null);
    setMultiIds((cur) => cur.filter((id) => !gone.has(id)));
    setToast({ text: `Deleted ${ids.length} takeoff${ids.length === 1 ? '' : 's'}`, undo: true });
  }

  const addMeasurement = (points: Pt[], openings?: number) => {
    if (!sheet || !activeType) return;
    const m = { id: newId(), sheetId: sheet.id, typeId: activeType.id, points, holes: [], ...(openings ? { openings } : {}) };
    // Types picked together (⌘- or Shift-click) each get the same takeoff.
    commit((p) => ({ ...p, measurements: [...p.measurements, ...withPartners(m)] }), tool === 'fill' ? 'Fill room' : 'Measure');
    return m.id;
  };

  const chooseType = (t: TakeoffType, together = false) => {
    // ⌘- or Shift-click: take this type off together with the active one, when both are
    // measured the same way; again to drop it.
    if (together && activeType && t.id !== activeType.id) {
      if (t.kind !== activeType.kind) {
        const how = (k: TakeoffType['kind']) => (k === 'area' ? 'area' : k === 'linear' ? 'length' : 'count');
        setToast({ text: `${t.name} is measured as ${how(t.kind)} and ${activeType.name} as ${how(activeType.kind)}: only types measured the same way can be taken off together.`, undo: false });
        return;
      }
      const ids = partnerTypes.map((x) => x.id);
      const next = ids.includes(t.id) ? ids.filter((id) => id !== t.id) : [...ids, t.id];
      setPartnerTypeIds(next);
      if (next.length) setToast({ text: `Taking off ${next.length + 1} types together: each takeoff goes to all of them.`, undo: false });
      return;
    }
    setPartnerTypeIds([]);
    setActiveTypeId(t.id);
    setSelectedId(null);
    // Its takeoffs stand out on the drawing and in the takeoff list until Esc.
    setMultiIds([]);
    setLitTypeId(t.id);
    if (tool === 'select' || tool === 'calibrate' || (tool === 'fill' && t.kind !== 'area') || (tool === 'symbol' && t.kind !== 'count') || (tool === 'trace' && t.kind !== 'linear') || tool === 'cutout') setTool('measure');
  };

  const query = sheetFilter.trim().toLowerCase();
  const hitsOn = (id: string) => (textHits && textHits.q === query ? textHits.hits.get(id) : undefined);
  const filteredSheets = project.sheets.filter((s) => s.name.toLowerCase().includes(query) || (s.title ?? '').toLowerCase().includes(query) || hitsOn(s.id));
  // Text that is exactly the search (a tag such as WC-1 or EX-1, not WC-10), on current sheets.
  const exactHits = textHits && textHits.q === query ? project.sheets.filter((s) => !s.superseded).flatMap((s) => (hitsOn(s.id) ?? []).filter((t) => t.str.trim().toLowerCase() === query).map((t) => ({ sheetId: s.id, t }))) : [];
  const exactTags = exactHits.length;
  const totalFor = (typeId: string) => totals.find((t) => t.type.id === typeId);
  const scaleState = !sheet ? 'none' : !sheet.metersPerPoint ? 'unset' : sheet.scaleSource === 'detected' ? 'check' : 'set';
  const renderSheet = (s: Sheet) => {
              const count = project.measurements.filter((m) => m.sheetId === s.id).length;
              const state = !s.metersPerPoint ? 'unset' : s.scaleSource === 'detected' ? 'check' : 'set';
              return (
                <li key={s.id}>
                  <button
                    className={`source-row ${s.id === sheetId ? 'active' : ''}`}
                    onClick={() => {
                      setSheetId(s.id);
                      setSelectedId(null);
                      // Text found on the sheet: show it, the next one on each further click.
                      const hits = hitsOn(s.id);
                      if (hits) {
                        hitTurn.current = s.id === sheetId ? hitTurn.current + 1 : 0;
                        const t = hits[hitTurn.current % hits.length];
                        // With the drawing around it.
                        const r = Math.max(t.w, t.h) / 2 + 120;
                        setFocus((f) => ({ box: [t.cx - r, t.cy - r, t.cx + r, t.cy + r], n: (f?.n ?? 0) + 1 }));
                      }
                    }}
                    onDoubleClick={async () => {
                      const name = await askText('Rename sheet', { initial: s.name });
                      if (name?.trim()) updateSheet(s.id, { name: name.trim() }, 'Rename sheet');
                    }}
                    title="Double-click to rename"
                  >
                    <Icon name="sheet" size={16} />
                    <span className="row-main">
                      <span className="row-title sheet-name" title={s.title}>
                        {s.name}
                        {s.title && <span className="sheet-title"> {s.title}</span>}
                      </span>
                      <span className={`row-sub scale-${state}`}>
                        {state === 'check' && <span className="check-dot" title="Read from the sheet; check it against a dimension" />}
                        {s.metersPerPoint ? s.scaleLabel : 'No scale'}
                        {state === 'check' && <span title="Read from the sheet; check it against a dimension"> · check</span>}
                        {s.done ? <span className="done-tag" title="Marked done"> · done</span> : null}
                        {hitsOn(s.id) ? <span className="found-tag"> · {hitsOn(s.id)!.length} found</span> : null}
                        {s.repeat ? <span className="repeat-tag" title={`Takeoffs on this sheet count ${s.repeat} times`}> · ×{s.repeat}</span> : null}
                      </span>
                    </span>
                    {count > 0 && (
                      <span className="badge" title={`${count} takeoff${count === 1 ? '' : 's'} on this sheet`}>
                        {count}
                      </span>
                    )}
                  </button>
                </li>
              );
            };

  const toolDisabled = (id: Tool) => !page || (id === 'cutout' && selectedType?.kind !== 'area');
  const toolTitle = (t: (typeof TOOLS)[number]) => `${t.help} (${t.key})${t.id === 'cutout' && selectedType?.kind !== 'area' ? ' — select an area first' : ''}`;


  // What the AI's tools (src/mcp/tools.ts) reach: the same actions as the buttons, so every
  // change is undoable, logged and saved to the project's folder.
  mcpCtxRef.current = {
    project: () => projectRef.current,
    commit,
    undo: () => {
      const could = past.current.length > 0;
      undo();
      return could;
    },
    listProjects,
    openProject: async (id) => {
      const p = await loadProjectById(id);
      if (!p) return false;
      await flush();
      await openProjectState(p);
      return true;
    },
    createProject: (name, units) => createProjectNamed(name, units),
    readPdf: (path) => {
      if (!desktopApi?.mcp) throw new Error('Adding drawings by path needs the desktop app.');
      return desktopApi.mcp.readPdf(path);
    },
    addDrawing: async (name, data) => {
      try {
        return (await addDrawingData(name, data)).sheets;
      } finally {
        supersedeReissued();
      }
    },
    page: async (s) => (await pdfsRef.current.get(s.docId)?.getPage(s.page)) ?? null,
    doc: (id) => pdfsRef.current.get(id),
    docs: () => [...pdfsRef.current.values()],
    texts: sheetTexts,
    access: () => setAccess(),
    render: async (s, region, scale, withTakeoffs) => {
      const pg = await pdfsRef.current.get(s.docId)?.getPage(s.page);
      if (!pg) throw new Error(`${s.name}'s drawing file is not on this computer.`);
      return renderRegion(pg, s, projectRef.current!, region, scale, withTakeoffs);
    },
    exportExcel: async () => {
      const blob = await exportWorkbook(projectRef.current!, activityRef.current, roomOf);
      const path = await saveToProject(workbookName(), blob);
      if (!path) throw new Error('The project needs drawings or takeoffs before it has a folder to save into.');
      return path;
    },
    showSheet: (id) => setSheetId(id),
    projectFolder: async () => {
      const at = await projectDir().catch(() => null);
      const sep = desktopApi?.platform === 'win32' ? '\\' : '/';
      if (at && 'root' in at) return `${at.root}${sep}${at.dir}`;
      if (!at || !syncFolder) return null;
      return `${syncFolder}${sep}${at.dir}`;
    },
    maxOpening: () => maxOpening,
    wholeSet: (watch?: boolean) => takeOffEverything(!!watch),
    smartIndex: async () => (await openLinks())?.index ?? null,
    drawingGraph: () => openLinks(),
    projectMap: async () => {
      const g = await openLinks();
      const q = projectRef.current;
      if (!q) return null;
      return buildProjectMap(g, (q.specs ?? []).flatMap((d) => (d.book ? [d.book] : [])), q.sheets, g?.specRefs ?? [], q.docs);
    },
    sheetLines: async (s) => {
      const pdf = pdfsRef.current.get(s.docId);
      return pdf ? segmentsOf(await pdf.getPage(s.page)) : [];
    },
    snapshot3d: async (scene, v) => (await import('./scene3d/render')).snapshot(scene, v as ModelView),
    show3d: () => setView('build'),
    showTag: (key: string) => {
      const g = graphRef.current?.graph;
      const e = g ? [...entries(g.index).values()].find((x) => x.key === key) : undefined;
      if (!g || !e) return;
      setLinksOn(true);
      setCardEntry(e);
      const defs = definitionsOf(e, g);
      follow(defs.length ? defs : (g.index.places[key] ?? []), e.code, e);
    },
  };

  return (
    <div className={`app${folded.left ? ' left-folded' : ''}${folded.right ? ' right-folded' : ''}`}>
      <ExploreHost open={exploreOpen} onOpenChange={setExploreOpen} liveProject={project} onBuild={()=>setView('build')} onOpenTakeoff={s=>{setView('drawings');follow([{sheetId:s.id,box:[0,0,s.width,s.height],label:s.name}],s.name);}} />
      <header className="titlebar">
        <input
          ref={projectFileInput}
          type="file"
          accept=".takeoff,.zip,application/zip"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void openProjectFile(f);
            e.target.value = '';
          }}
        />
        <div className="tb-left">
          <button
            className="icon-button small pane-toggle"
            onClick={() => togglePane('left')}
            aria-pressed={!folded.left}
            aria-label={folded.left ? 'Show sheets and takeoff types' : 'Hide sheets and takeoff types'}
            title={folded.left ? 'Show the sheets and takeoff types panel' : 'Hide the sheets and takeoff types panel'}
          >
            <Icon name="panelLeft" />
          </button>
          <div className="app-mark" aria-hidden="true">
            <svg viewBox="0 0 20 20" width="20" height="20">
              <rect x="1" y="1" width="18" height="18" rx="5" fill="var(--accent)" />
              <path d="M5.2 12.4C5.2 8.9 7.3 6.3 10 6.3s4.8 2.6 4.8 6.1z" fill="#fff" />
              <path d="M4 12.2h11.6c.6 0 1.1.3 1.5.7l.2.3c.1.2 0 .4-.2.4H4.4c-.3 0-.5-.2-.5-.5v-.6z" fill="#fff" />
              <path d="M15.3 3.2q0 1.6 1.6 1.6q-1.6 0-1.6 1.6q0-1.6-1.6-1.6q1.6 0 1.6-1.6z" fill="#ffc21a" />
            </svg>
          </div>
          <input
            id="project-name"
            className="project-name"
            aria-label="Project name"
            value={project.name}
            onChange={(e) => {
              const name = e.target.value;
              const next = { ...projectRef.current!, name };
              projectRef.current = next;
              setProject(next);
            }}
          />
          <button
            ref={projectsButton}
            className="icon-button small"
            onClick={() => setPopover(popover === 'projects' ? null : 'projects')}
            aria-expanded={popover === 'projects'}
            aria-label="Projects"
            title="Projects"
          >
            <Icon name="chevronDown" size={14} />
          </button>
          <div className="segmented view-switch" role="tablist" aria-label="Workspace">
            {(
              [
                ['drawings', 'Drawings', 'sheet'],
                ['specs', 'Specs', 'doc'],
                ['map', 'Map', 'graph'],
                ['build', 'Build', 'walls'],
              ] as const
            ).map(([v, label, icon]) => (
              <button key={v} role="tab" aria-label={label} aria-selected={view === v} className={view === v ? 'on' : ''} onClick={() => setView(v)} title={v === 'drawings' ? 'The drawings and the takeoff' : v === 'specs' ? 'The specification, read into its sections' : v === 'map' ? 'The spec and the drawings, tied together' : 'Build it: the building, the schedule and its construction, from the takeoff and the spec'}>
                <Icon name={icon} size={14} />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className={`tb-center ${view !== 'drawings' ? 'hidden-view' : ''}`}>
          <div className="segmented tools" role="toolbar" aria-label="Tools">
            {TOOLS.map((t) => (
              <button
                key={t.id}
                className={tool === t.id ? 'on' : ''}
                aria-pressed={tool === t.id}
                disabled={toolDisabled(t.id)}
                onClick={() => chooseTool(t.id)}
                title={toolTitle(t)}
              >
                <Icon name={t.icon} size={16} />
                <span className={t.id === 'trace' || t.id === 'cutout' ? 'tool-label minor' : t.id === 'box' ? 'tool-label box' : 'tool-label'}>{t.label}</span>
              </button>
            ))}
          </div>
          {sheet && (
            <button
              ref={scaleButton}
              className={`scale-pill ${scaleState}`}
              onClick={() => setPopover(popover === 'scale' ? null : 'scale')}
              aria-expanded={popover === 'scale'}
              title="Drawing scale for this sheet"
            >
              <Icon name="scale" size={16} />
              <span>{sheet.metersPerPoint ? sheet.scaleLabel : 'Set scale'}</span>
              {scaleState === 'check' && <span className="pill-badge">Check</span>}
              <Icon name="chevronDown" size={12} />
            </button>
          )}
          {sheet && (
            <button
              ref={automateButton}
              className="ai-button"
              onClick={() => setPopover(popover === 'automate' ? null : 'automate')}
              aria-expanded={popover === 'automate'}
              title="Read assemblies, take off walls, fill rooms"
            >
              <Icon name="sparkle" size={16} />
              <span>Automate</span>
              <Icon name="chevronDown" size={12} />
            </button>
          )}

        </div>

        <div className="tb-right">
          <button className="icon-button" onClick={undo} disabled={!canUndo} title="Undo (⌘Z)" aria-label="Undo">
            <Icon name="undo" />
          </button>
          <button className="icon-button" onClick={redo} disabled={!canRedo} title="Redo (⇧⌘Z)" aria-label="Redo">
            <Icon name="redo" />
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="application/pdf"
            multiple
            hidden
            onChange={(e) => {
              if (e.target.files?.length) void upload(e.target.files);
              e.target.value = '';
            }}
          />
          {!isHosted && (
            <button
              className={`secondary chat-toggle${chatOpen ? ' on' : ''}${hasAiKey() ? '' : ' byo'}`}
              onClick={() => setChatOpen((o) => !o)}
              title={hasAiKey() ? 'Ask AI about this project' : 'Connect your own AI: Claude or ChatGPT'}
              aria-pressed={chatOpen}
            >
              <Icon name="sparkle" size={16} />
              <span className="hide-narrow">{hasAiKey() ? 'Ask AI' : 'Connect AI'}</span>
            </button>
          )}
          <button className="secondary" onClick={() => fileInput.current?.click()} title="Add PDF drawings">
            <Icon name="upload" size={16} />
            <span className="hide-narrow">
              Add<span className="hide-medium"> drawings</span>
            </span>
          </button>
          <button
            ref={exportButton}
            className="primary"
            onClick={() => setPopover(popover === 'export' ? null : 'export')}
            disabled={!project.measurements.length}
            title="Export the takeoff"
            aria-haspopup="menu"
          >
            <Icon name="download" size={16} />
            <span className="hide-narrow">Export</span>
          </button>
          <button ref={moreButton} className="icon-button" onClick={() => setPopover(popover === 'more' ? null : 'more')} aria-label="More" title="More">
            <Icon name="more" />
          </button>
          <button
            className="icon-button pane-toggle"
            onClick={() => togglePane('right')}
            aria-pressed={!folded.right}
            aria-label={folded.right ? 'Show quantities, takeoffs and history' : 'Hide quantities, takeoffs and history'}
            title={folded.right ? 'Show the quantities, takeoffs and history panel' : 'Hide the quantities, takeoffs and history panel'}
          >
            <Icon name="panelRight" />
          </button>
        </div>
      </header>

      <aside className="sidebar">
        <section className="source sheets">
          <div className="source-head">
            <h2>Sheets</h2>
            {project.sheets.length > 0 && (
              <button className="link-button files-button" onClick={() => setFilesOpen(true)} title="Add, remove, rename and reorder drawing and spec files">
                Files
              </button>
            )}
            {page && project.sheets.length > 0 && (
              <button className="link-button number-sheets" onClick={() => void autoNameSheets()} title="Name every sheet from its title block: sheet number, then drawing title">
                Number sheets
              </button>
            )}
            <span className="count">
              {project.sheets.some((x) => x.done)
                ? `${project.sheets.filter((x) => x.done).length} of ${project.sheets.length} done`
                : project.sheets.length || ''}
            </span>
          </div>
          {project.sheets.length > 1 && (
            <label className="search">
              <Icon name="search" size={14} />
              <input id="sheet-filter" placeholder="Search sheets and text" value={sheetFilter} onChange={(e) => setSheetFilter(e.target.value)} />
            </label>
          )}
          <ul className="source-list">
            {project.docs.length > 1
              ? project.docs.map((d) => {
                  const own = filteredSheets.filter((x) => x.docId === d.id);
                  if (!own.length && query) return null;
                  const all = project.sheets.filter((x) => x.docId === d.id);
                  const done = all.filter((x) => x.done).length;
                  const open = !collapsedDocs.has(d.id) || !!query;
                  return (
                    <Fragment key={d.id}>
                      <li className="doc-group">
                        <button
                          className="doc-head"
                          onClick={() => setCollapsedDocs((c) => (c.has(d.id) ? new Set([...c].filter((x) => x !== d.id)) : new Set(c).add(d.id)))}
                          onDoubleClick={async () => {
                            const name = await askText('Rename drawing file', { initial: d.name.replace(/\.pdf$/i, ''), hint: 'e.g. Architectural, Structural, Mechanical' });
                            if (name?.trim()) commit((p) => ({ ...p, docs: p.docs.map((x) => (x.id === d.id ? { ...x, name: name.trim() } : x)) }), 'Rename drawing file');
                          }}
                          aria-expanded={open}
                          title={`${d.name} · click to fold, double-click to rename`}
                        >
                          <span className={`doc-chevron ${open ? 'open' : ''}`}>
                            <Icon name="chevron" size={12} />
                          </span>
                          <span className="doc-name">{d.name.replace(/\.pdf$/i, '')}</span>
                          <span className="doc-building" title="Label these sheets are grouped under">
                            {buildingOfDoc(d)}
                          </span>
                          <span className="doc-count">{done ? `${done}/${all.length}` : all.length}</span>
                        </button>
                        <button className="icon-button small doc-building-edit" title="Rename the label this file is grouped under" aria-label={`Label ${d.name}`} onClick={() => void setDocBuilding(d.id)}>
                          <Icon name="edit" size={13} />
                        </button>
                        <button className="icon-button small danger doc-remove" title={`Remove ${d.name} and its takeoffs`} aria-label={`Remove ${d.name}`} onClick={() => void removeDrawings(d.id)}>
                          <Icon name="trash" size={13} />
                        </button>
                      </li>
                      {open && own.map(renderSheet)}
                    </Fragment>
                  );
                })
              : filteredSheets.map(renderSheet)}
          </ul>
          {project.sheets.length === 0 && <p className="source-empty">Drawings you add appear here, one row per sheet.</p>}
          {query.length >= 2 && textHits?.q !== query && <p className="source-empty">Searching the drawings…</p>}
          {query.length >= 2 && textHits?.q === query && !filteredSheets.length && <p className="source-empty">No sheet or drawing text matches “{sheetFilter.trim()}”.</p>}
          {exactTags > 0 && (
            <button className="link-button count-tags" onClick={() => void countTextTags()}>
              Count the {exactTags} “{sheetFilter.trim()}” tag{exactTags === 1 ? '' : 's'} as a takeoff…
            </button>
          )}
        </section>

        <section className="source types">
          <div className="source-head">
            <h2>Takeoff types</h2>
            <button
              ref={newTypeButton}
              className="icon-button small push-right"
              onClick={() => setPopover(popover === 'newtype' ? null : 'newtype')}
              title="New takeoff type"
              aria-label="New takeoff type"
              aria-haspopup="menu"
            >
              <Icon name="plus" size={16} />
            </button>
            <button className="icon-button small" onClick={() => void newGroup()} title="New group (a folder for takeoff types)" aria-label="New group">
              <Icon name="folderPlus" size={16} />
            </button>
            <button
              className={`link-button type-view ${typeView !== 'folders' ? 'on' : ''}`}
              onClick={() => chooseTypeView(typeView === 'folders' ? 'division' : typeView === 'division' ? 'building' : 'folders')}
              title={
                typeView === 'folders'
                  ? 'Showing your groups · click to show by estimate division'
                  : typeView === 'division'
                    ? 'Showing by division · click to show by file, then division'
                    : 'Showing by file, then division · click to show your groups'
              }
            >
              {typeView === 'folders' ? 'By group' : typeView === 'division' ? 'By division' : 'By file'}
            </button>
          </div>
          <ul className="source-list">
            {(() => {
              const byDivision = typeView === 'division';
              const divisionName = (t: TakeoffType) => t.division?.trim() || '';
              const groups = byDivision
                ? [...new Set(project.types.map(divisionName))]
                    .sort((a, b) => (!a ? 1 : !b ? -1 : a.localeCompare(b, undefined, { numeric: true })))
                    .map((d) => ({ id: `div:${d}`, name: d || 'No division' }))
                : (project.groups ?? []);
              const groupOf = (t: TakeoffType) => (byDivision ? `div:${divisionName(t)}` : t.groupId);
              const known = new Set(groups.map((g) => g.id));
              const eye = (ids: string[], hidden: boolean, label: string) => (
                <button
                  className={`icon-button small eye ${hidden ? 'off' : ''}`}
                  title={`${hidden ? 'Show' : 'Hide'} ${label} on the drawing (Option-click: show only ${ids.length > 1 ? 'these' : 'this'})`}
                  aria-label={`${hidden ? 'Show' : 'Hide'} ${label}`}
                  aria-pressed={!hidden}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (e.altKey) soloTypes(ids);
                    else setHidden(ids, !hidden);
                  }}
                >
                  <Icon name={hidden ? 'eyeOff' : 'eye'} size={15} />
                </button>
              );
              const dropProps = (groupId: string) => ({
                onDragOver: (e: React.DragEvent) => {
                  if (!dragType.current) return;
                  e.preventDefault();
                  setDropOn(groupId);
                },
                onDragLeave: () => setDropOn((d) => (d === groupId ? null : d)),
                onDrop: (e: React.DragEvent) => {
                  e.preventDefault();
                  if (dragType.current) moveToGroup(dragType.current, groupId || undefined);
                  dragType.current = null;
                  setDropOn(null);
                },
              });
              const renderType = (t: TakeoffType, own?: TypeTotals, keyPrefix = '') => {
                const tt = own ?? totalFor(t.id);
                return (
                  <li
                    key={keyPrefix + t.id}
                    className={`type-item ${t.hidden ? 'is-hidden' : ''} ${linkedTypeIds.includes(t.id) ? 'linked' : ''} ${(keyPrefix && keyPrefix !== 'unused|') || (!keyPrefix && groupOf(t) && known.has(groupOf(t)!)) ? 'in-group' : ''} ${keyPrefix.includes('|') && keyPrefix !== 'unused|' ? 'in-division' : ''}`}
                    draggable
                    onDragStart={(e) => {
                      dragType.current = t.id;
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', t.name);
                    }}
                    onDragEnd={() => {
                      dragType.current = null;
                      setDropOn(null);
                    }}
                  >
                    {eye([t.id], !!t.hidden, t.name)}
                    <button
                      className={`source-row ${t.id === activeTypeId || partnerTypes.some((x) => x.id === t.id) ? 'active' : ''}`}
                      onClick={(e) => chooseType(t, e.metaKey || e.ctrlKey || e.shiftKey)}
                      title={`Take off ${t.name} · ⌘- or Shift-click another type measured the same way to take both off together`}
                    >
                      <span className="dot" style={{ background: t.color }} />
                      <span className="row-main">
                        <span className="row-title type-name">{t.name}</span>
                        <span className="row-sub">
                          {t.kind === 'area' ? 'Area' : t.kind === 'linear' ? (t.headline === 'area' ? 'Wall area' : 'Length') : 'Count'}
                          {tt && tt.vars.N > 0 ? ` · ${formatQty(tt.primary)} ${tt.unit}` : ''}
                        </span>
                      </span>
                    </button>
                    <span className="row-actions-hover">
                      <button
                        className="icon-button small"
                        title="Move to a group"
                        aria-label={`Move ${t.name} to a group`}
                        onClick={(e) => setMoveMenu({ typeId: t.id, anchor: { current: e.currentTarget } })}
                      >
                        <Icon name="folder" size={14} />
                      </button>
                      <button className="icon-button small" title="Edit type" aria-label={`Edit ${t.name}`} onClick={() => setEditingTypeId(t.id)}>
                        <Icon name="edit" size={14} />
                      </button>
                      <button className="icon-button small danger" title="Delete type and its takeoffs" aria-label={`Delete ${t.name}`} onClick={() => deleteType(t.id)}>
                        <Icon name="trash" size={14} />
                      </button>
                    </span>
                  </li>
                );
              };
              if (typeView === 'building') {
                // Each building, its divisions, and the types taken off on it with that building's quantities.
                const fold = (id: string) => setCollapsedGroups((c) => (c.has(id) ? new Set([...c].filter((x) => x !== id)) : new Set(c).add(id)));
                const order = (a: string, b: string) => (!a ? 1 : !b ? -1 : a.localeCompare(b, undefined, { numeric: true }));
                const usedAnywhere = new Set<string>();
                const sections = buildingTotals.map(({ building, totals: bt }) => {
                  const used = bt.filter((x) => x.vars.N > 0 || x.unscaled > 0);
                  for (const x of used) usedAnywhere.add(x.type.id);
                  const bid = `b:${building}`;
                  const open = !collapsedGroups.has(bid);
                  const divisions = [...new Set(used.map((x) => divisionName(x.type)))].sort(order);
                  return (
                    <Fragment key={bid}>
                      <li className="type-group building-group">
                        {used.length ? eye(used.map((x) => x.type.id), used.every((x) => x.type.hidden), building) : <span className="eye-space" />}
                        <button className="doc-head group-head" onClick={() => fold(bid)} aria-expanded={open} title={`${building} · click to fold`}>
                          <span className={`doc-chevron ${open ? 'open' : ''}`}>
                            <Icon name="chevron" size={12} />
                          </span>
                          <Icon name="folder" size={14} />
                          <span className="doc-name">{building}</span>
                          <span className="doc-count">{used.length}</span>
                        </button>
                      </li>
                      {open &&
                        divisions.map((d) => {
                          const did = `${bid}|${d}`;
                          const dOpen = !collapsedGroups.has(did);
                          const members = used.filter((x) => divisionName(x.type) === d);
                          return (
                            <Fragment key={did}>
                              <li className="type-group division-group">
                                <span className="eye-space" />
                                <button className="doc-head group-head" onClick={() => fold(did)} aria-expanded={dOpen} title={`${d || 'No division'} in ${building} · click to fold`}>
                                  <span className={`doc-chevron ${dOpen ? 'open' : ''}`}>
                                    <Icon name="chevron" size={12} />
                                  </span>
                                  <span className="doc-name">{d || 'No division'}</span>
                                  <span className="doc-count">{members.length}</span>
                                </button>
                              </li>
                              {dOpen && members.map((x) => renderType(x.type, x, `${did}|`))}
                            </Fragment>
                          );
                        })}
                    </Fragment>
                  );
                });
                const unused = project.types.filter((t) => !usedAnywhere.has(t.id));
                return (
                  <>
                    {sections}
                    {unused.length > 0 && (
                      <li className="type-group loose">
                        <span className="eye-space" />
                        <span className="group-head muted">Not taken off yet</span>
                      </li>
                    )}
                    {unused.map((t) => renderType(t, undefined, 'unused|'))}
                  </>
                );
              }
              const loose = project.types.filter((t) => !groupOf(t) || !known.has(groupOf(t)!));
              return (
                <>
                  {groups.map((g) => {
                    const members = project.types.filter((t) => groupOf(t) === g.id);
                    const open = !collapsedGroups.has(g.id);
                    const allHidden = members.length > 0 && members.every((t) => t.hidden);
                    return (
                      <Fragment key={g.id}>
                        <li className={`type-group ${dropOn === g.id ? 'drop' : ''} ${allHidden ? 'is-hidden' : ''}`} {...dropProps(g.id)}>
                          {members.length ? eye(members.map((t) => t.id), allHidden, `the ${g.name} group`) : <span className="eye-space" />}
                          <button
                            className="doc-head group-head"
                            onClick={() => setCollapsedGroups((c) => (c.has(g.id) ? new Set([...c].filter((x) => x !== g.id)) : new Set(c).add(g.id)))}
                            onDoubleClick={() => void (byDivision ? renameDivision(g.id.slice(4)) : renameGroup(g.id))}
                            aria-expanded={open}
                            title={`${g.name} · click to fold, double-click to rename, drag types here to file them`}
                          >
                            <span className={`doc-chevron ${open ? 'open' : ''}`}>
                              <Icon name="chevron" size={12} />
                            </span>
                            <Icon name="folder" size={14} />
                            <span className="doc-name">{g.name}</span>
                            <span className="doc-count">{members.length}</span>
                          </button>
                          <span className="row-actions-hover">
                            <button
                              className="icon-button small"
                              title={byDivision ? 'Rename the division for all its types (an existing division merges them)' : 'Rename group'}
                              aria-label={`Rename ${g.name}`}
                              onClick={() => void (byDivision ? renameDivision(g.id.slice(4)) : renameGroup(g.id))}
                            >
                              <Icon name="edit" size={13} />
                            </button>
                            <button className="icon-button small danger" hidden={byDivision} title="Remove the group (its types are kept)" aria-label={`Remove group ${g.name}`} onClick={() => deleteGroup(g.id)}>
                              <Icon name="trash" size={13} />
                            </button>
                          </span>
                        </li>
                        {open && members.map((t) => renderType(t))}
                        {open && !members.length && <li className="group-empty">Drag types here, or use a type’s folder button</li>}
                      </Fragment>
                    );
                  })}
                  {groups.length > 0 && (loose.length > 0 || dropOn !== null) && (
                    <li className={`type-group loose ${dropOn === '' ? 'drop' : ''}`} {...dropProps('')}>
                      <span className="eye-space" />
                      <span className="group-head muted">No group</span>
                    </li>
                  )}
                  {loose.map((t) => renderType(t))}
                </>
              );
            })()}
          </ul>
        </section>
      </aside>

      <main className="stage">
        <Viewer
          page={page}
          sheet={sheet}
          measurements={shownMeasurements}
          types={project.types}
          activeType={activeType}
          units={project.units}
          tool={tool}
          selectedId={selectedId}
          onSelect={(id) => {
            setSelectedId(id);
            setMultiIds([]);
            setLitTypeId(null);
            if (id) setEditingTypeId(null);
          }}
          multiIds={picked.map((m) => m.id)}
          litTypeId={litTypeId}
          onMultiSelect={(ids, add) => {
            setSelectedId(null);
            setLitTypeId(null);
            setMultiIds((cur) => (add ? [...new Set([...cur, ...ids])] : ids));
          }}
          onDeleteMany={deleteMeasurements}
          onAdd={addMeasurement}
          onReplacePoints={(id, points, source = 'Fill room', openings) =>
            commit((p) => ({ ...p, measurements: p.measurements.map((m) => (m.id === id ? { ...m, points, openings, statedLength: undefined } : m)) }), source)
          }
          onMoveTakeoff={(id, points, holes) =>
            commit((p) => ({ ...p, measurements: p.measurements.map((m) => (m.id === id ? { ...m, points, holes } : m)) }), 'Move takeoff')
          }
          getWallModel={() => (page && sheet ? wallModelFor(page, sheet, maxOpening) : null)}
          onAddHole={(id, ring) =>
            commit(
              (p) => ({ ...p, measurements: p.measurements.map((m) => (m.id === id ? { ...m, holes: [...m.holes, ring] } : m)) }),
              'Cutout',
            )
          }
          onDelete={(id) => deleteMeasurements([id])}
          onCalibrate={(mpp, label) => sheet && updateSheet(sheet.id, { metersPerPoint: mpp, scaleLabel: label, scaleSource: 'calibrated' }, 'Calibrate')}
          onToolDone={() => setTool('select')}
          onFindSymbols={(box) => void (numberPick ? readNumberBox(box) : legendPick ? readLegendBox(box) : countSymbols(box))}
          onPickSymbol={(at, reach) => void pickSymbolAt(at, reach)}
          onTrace={(at, reach) => void traceAt(at, reach)}
          focus={focus}
          highlights={sheet ? hitsOn(sheet.id) : undefined}
          links={sheetLinks.length ? { items: sheetLinks, title: (l) => linkTitle(l, graph!), color: (l) => (l.tagKind ? kindColor(l.tagKind) : l.kind === 'view' ? '#8a3fc6' : l.kind === 'note' || l.node.startsWith('note:') ? NOTE_COLOR : '#0071e3'), onFollow: followLink } : undefined}
          flash={flash && sheet && flash.sheetId === sheet.id ? flash : undefined}
        />

        {(navBack.current.length > 0 || navFwd.current.length > 0) && (
          <div className="nav-buttons" role="group" aria-label="Back and forward">
            <button className="icon-button" onClick={() => navigate('back')} disabled={!navBack.current.length} title="Back to where you were" aria-label="Back">
              <Icon name="back" size={16} />
            </button>
            <button className="icon-button" onClick={() => navigate('forward')} disabled={!navFwd.current.length} title="Forward" aria-label="Forward">
              <Icon name="forward" size={16} />
            </button>
          </div>
        )}

        {sheet && !linksOn && (
          <button className={`links-fab ${navBack.current.length || navFwd.current.length ? 'shifted' : ''}`} onClick={() => void openLinks()} title="Link the set: detail bubbles, sheet references, schedules and tags become clickable">
            <Icon name="link" size={16} />
            Links
          </button>
        )}

        {linksOn && graph && (
          <LinksBar graph={graph} byKey={graphByKey} defs={defsOf} onGo={(to, label, e) => follow(to, label, e)} onMap={() => setMapOpen(true)} onRebuild={() => void openLinks(true)} onClose={() => setLinksOn(false)} />
        )}

        {graph && trail && (
          <FollowBar
            graph={graph}
            trail={trail}
            onStep={(i) => {
              setTrail({ ...trail, i });
              goTo(trail.to[i]);
            }}
            onDetails={trail.entry ? () => setCardEntry(trail.entry!) : undefined}
            onClose={() => setTrail(null)}
          />
        )}

        {graph && cardEntry && (
          <TagCard
            graph={graph}
            dict={graphDict}
            sheets={project.sheets}
            entry={cardEntry}
            onPick={(e) => {
              setCardEntry(e);
              const d = definitionsOf(e, graph);
              follow(d.length ? d : (graph.index.places[e.key] ?? []), e.code, e);
            }}
            onGo={(to, label, e) => follow(to, label, e)}
            onClose={() => setCardEntry(null)}
          />
        )}

        {graph && mapOpen && (
          <DrawingMap
            graph={graph}
            currentSheet={sheetId}
            onOpenSheet={(id) => {
              setMapOpen(false);
              const s = project.sheets.find((x) => x.id === id);
              if (s) follow([{ sheetId: id, box: [0, 0, s.width, s.height], label: `${s.name}${s.title ? ` · ${s.title}` : ''}` }], s.name);
            }}
            onGo={(to, label) => {
              setMapOpen(false);
              follow(to, label);
            }}
            onClose={() => setMapOpen(false)}
          />
        )}

        {picked.length > 0 && (
          <div className={`selection-bar ${linksOn ? 'below-smart' : ''}`} role="toolbar" aria-label="Selected takeoffs">
            <span className="selection-count">{picked.length} selected</span>
            <span className="selection-types">{pickedSummary(picked, project.types)}</span>
            <button onClick={() => setMultiIds([])}>Clear</button>
            <button className="danger-solid" onClick={() => deleteMeasurements(picked.map((m) => m.id))}>
              <Icon name="trash" size={15} /> Delete {picked.length}
            </button>
          </div>
        )}

        {project.sheets.length === 0 && (
          <div className="welcome">
            <div className="welcome-card">
              <div className="welcome-icon">
                <Icon name="doc" size={28} />
              </div>
              <h1>Start a takeoff</h1>
              <p>
                Add a PDF drawing set. Every page becomes a sheet, with its number and scale read for you. Measure by hand, fill a room with one click,
                count every copy of a symbol, or let Automate take off walls by type, rooms and their finishes.
              </p>
              <button className="primary large" onClick={() => fileInput.current?.click()}>
                <Icon name="upload" size={18} /> Add drawings
              </button>
              <button className="link-button try-sample" onClick={() => void openSample()}>
                No drawings handy? Try a sample plan
              </button>
              <span className="try-sample">
                Or tour a sample project with a 3D model built by AI:{' '}
                <button className="link-button" onClick={() => void openSampleModel(1)}>
                  #1 ski lodge
                </button>{' '}
                ·{' '}
                <button className="link-button" onClick={() => void openSampleModel(2)}>
                  #2 maintenance shop
                </button>{' '}
                ·{' '}
                <button className="link-button" onClick={() => void openSampleModel(3)}>
                  #3 restaurant repaint
                </button>{' '}
                ·{' '}
                <button className="link-button" onClick={() => void openSampleModel(4)}>
                  #4 residential units
                </button>
              </span>
              <div className="welcome-units">
                <span>Measure in</span>
                <div className="segmented small" role="radiogroup" aria-label="Units">
                  {(['metric', 'imperial'] as const).map((u) => (
                    <button
                      key={u}
                      role="radio"
                      aria-checked={project.units === u}
                      className={project.units === u ? 'on' : ''}
                      disabled={project.measurements.length > 0}
                      onClick={async () => {
                        if (project.units === u) return;
                        // Nothing measured yet. The untouched starter types are swapped for the
                        // other units' set (the user's own, if saved); types made or edited are kept.
                        const own = await loadStarterTypes();
                        const names = project.types.map((t) => t.name).join('|');
                        const untouched =
                          names === defaultTypes(project.units).map((t) => t.name).join('|') ||
                          (own?.units === project.units && names === own.types.map((t) => t.name).join('|'));
                        const next = own?.units === u && own.types.length ? own.types.map((t) => ({ ...t, id: newId() })) : defaultTypes(u);
                        commit((p) => (untouched ? { ...p, units: u, types: next } : projectInUnits(p, u)), 'Units');
                        if (untouched) setActiveTypeId(null);
                      }}
                    >
                      {u === 'metric' ? 'Metric (m, m²)' : 'Imperial (ft, SF)'}
                    </button>
                  ))}
                </div>
              </div>
              <p className="welcome-foot">
                Projects and drawings are saved on this computer and work offline.{' '}
                <button className="link-button" onClick={() => setAiDialog('help')}>
                  Quick start
                </button>
              </p>
            </div>
          </div>
        )}

        {page && sheet && !sheet.metersPerPoint && (
          <div className="scale-banner" role="status">
            <span>
              <b>Scale not set.</b> Takeoffs on this sheet aren’t counted until it has one.
            </span>
            <button className="primary small-button" onClick={() => setPopover('scale')}>
              Set scale
            </button>
          </div>
        )}
        {page && sheet?.metersPerPoint && scanned?.sheetId === sheet.id && !scanned.dismissed && (
          <div className="scale-banner info-banner" role="status">
            <span>
              <b>Scanned sheet.</b> It’s an image, so Fill, Trace, Symbols and Automate can’t read it. Measure by hand (M).
            </span>
            <button className="small-button" onClick={() => setScanned({ sheetId: sheet.id, dismissed: true })}>
              OK
            </button>
          </div>
        )}
        {tool === 'fill' && page && (
          <div className="tool-options">
            <label htmlFor="max-opening">Close openings up to</label>
            <input
              id="max-opening"
              type="number"
              min={0.5}
              step={project.units === 'metric' ? 0.5 : 1}
              value={project.units === 'metric' ? maxOpening : Math.round(maxOpening / 0.3048)}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (v > 0) setMaxOpening(project.units === 'metric' ? v : v * 0.3048);
              }}
            />
            <span>{project.units === 'metric' ? 'm' : 'ft'}</span>
          </div>
        )}

        {page && (
          <div className="hint-pill">
            {numberPick && tool === 'symbol'
              ? `Drag a box around the sheet ${numberPick} in the title block; the same spot is read on every sheet · Esc cancels`
              : legendPick && tool === 'symbol'
                ? 'Drag a box around the legend: its symbols and their labels · Esc cancels'
                : toolHint(tool, activeType, sheet)}
          </div>
        )}
        {busy && (
          <div className="busy">
            <span className="spinner small" /> {busy}
          </div>
        )}
        {toast && (
          <div className="toast" role="status">
            <span>{toast.text}</span>
            {toast.action && (
              <button
                onClick={() => {
                  toast.action!.run();
                  setToast(null);
                }}
              >
                {toast.action.label}
              </button>
            )}
            {toast.sticky && (
              <button aria-label="Dismiss" onClick={() => setToast(null)}>
                Later
              </button>
            )}
            {toast.undo && toast.after === historyRev.current && (
              <button
                onClick={() => {
                  undo();
                  setToast(null);
                }}
              >
                Undo
              </button>
            )}
          </div>
        )}
      </main>

      <input
        ref={specInput}
        type="file"
        accept="application/pdf"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files?.length) void addSpecs(e.target.files);
          e.target.value = '';
        }}
      />
      {chatOpen && project && (
        <ChatPanel
          about={`The open project: ${project.name || 'Untitled'}. ${project.sheets.filter((x) => !x.superseded).length} drawing sheets, ${mergeSections(specBooks).length} spec sections${specBooks.some((b) => b.addendum) ? `, ${specBooks.filter((b) => b.addendum).length} addenda` : ''}, ${project.measurements.length} takeoffs. Units: ${project.units}.`}
          run={(name, args) => {
            const go = async () => {
              if (!mcpCtxRef.current) return { content: [{ type: 'text' as const, text: 'Takeoff AI is still opening.' }], isError: true };
              return await runTool(mcpCtxRef.current, name, args);
            };
            const next = mcpQueue.current.then(go, go);
            mcpQueue.current = next.catch(() => undefined);
            return next;
          }}
          sheets={project.sheets.filter((x) => !x.superseded).map((x) => ({ id: x.id, name: x.name }))}
          sections={mergeSections(specBooks).map((x) => ({ key: x.key, title: x.title, docId: x.docId, page: x.pages[0] ?? 1 }))}
          onOpenSheet={(id) => {
            setView('drawings');
            setSheetId(id);
          }}
          onOpenSection={(x) => {
            setSpecTarget({ docId: x.docId, page: x.page, key: x.key, n: Date.now() });
            setView('specs');
          }}
          onSettings={() => setAiDialog('settings')}
          onConnect={desktopApi?.mcp ? () => setAiDialog('connect') : undefined}
          onClose={() => setChatOpen(false)}
        />
      )}
      {filesOpen && (
        <FileManager
          docs={project.docs}
          specs={project.specs ?? []}
          sheets={project.sheets}
          measurements={project.measurements}
          onRename={renameFile}
          onReorder={reorderFiles}
          onRemove={(k, ids) => void removeFiles(k, ids)}
          onReorderSheets={reorderSheets}
          onRemoveSheets={(ids) => void removeSheets(ids)}
          onAdd={(k) => (k === 'drawings' ? fileInput.current?.click() : specInput.current?.click())}
          onClose={() => setFilesOpen(false)}
        />
      )}
      {view === 'specs' && (
        <div className="view-pane spec-pane">
          <SpecView
            specs={project.specs ?? []}
            pdfOf={specPdfOf}
            map={projectMap}
            sheetByName={(n) => sheetByNumber.get(norm(n))}
            target={specTarget}
            reading={specReading}
            onAdd={() => specInput.current?.click()}
            onRemove={removeSpec}
            onManage={() => setFilesOpen(true)}
            onOpenDrawing={(to, label) => {
              setView('drawings');
              follow(to, label);
            }}
            onShowOnMap={(id) => {
              setMapFocus({ id, n: Date.now() });
              setView('map');
            }}
          />
        </div>
      )}
      {view === 'build' && (
        <div className="view-pane build-pane">
          <Suspense fallback={<div className="bld-loading">Opening Build It…</div>}>
            <BuildView
              key={project.id}
              project={project}
              sections={buildSections}
              specText={specTextOf}
              sheetText={sheetTextOf}
              sheetLines={buildSheetLines}
              revisions={buildRevisions}
              onEdits={(build) => commit((p) => ({ ...p, build }), 'Build It setup', 'build-edits')}
              onOpenSpec={(docId, page, key) => {
                setSpecTarget({ docId, page, key, n: Date.now() });
                setView('specs');
              }}
              onOpenDrawing={(to, label) => {
                setView('drawings');
                follow(to, label);
              }}
              onSave={(name, data) => void saveFile(name, data)}
              onOpenSample={() => void openSampleModel(1)}
              renderSheet={renderSheetRegion}
              onClose={() => setView('drawings')}
            />
          </Suspense>
        </div>
      )}
      {view === 'map' && (
        <div className="view-pane map-pane">
          {projectMap && projectMap.nodes.length ? (
            <ProjectMap
              onAiSettings={isHosted ? undefined : () => setAiDialog('settings')}
              data={projectMap}
              focus={mapFocus}
              onOpenSpec={(docId, page, key) => {
                setSpecTarget({ docId, page, key, n: Date.now() });
                setView('specs');
              }}
              onOpenDrawing={(to, label) => {
                setView('drawings');
                follow(to, label);
              }}
              onClose={() => setView('drawings')}
            />
          ) : (
            <div className="pmap-empty">
              <div>
                <h2>{busy ?? 'Nothing to map yet'}</h2>
                <p>{project.sheets.length ? 'Add the specification to tie its sections to the drawings.' : 'Add the drawings and the specification; the map ties every section to what the drawings show.'}</p>
                <div className="pmap-empty-actions">
                  {!project.sheets.length && (
                    <button className="secondary" onClick={() => fileInput.current?.click()}>
                      Add drawings
                    </button>
                  )}
                  {!(project.specs ?? []).length && (
                    <button className="primary" onClick={() => specInput.current?.click()}>
                      Add spec PDF
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
      <aside className="inspector-pane">
        {editingType ? (
          <TypeEditor
            type={editingType}
            units={project.units}
            totals={totalFor(editingType.id)?.vars}
            onChange={updateType}
            onDelete={() => deleteType(editingType.id)}
            onDuplicate={() => {
              const t = editingType;
              const copy: TakeoffType = {
                ...t,
                id: newId(),
                name: `${t.name} (copy)`,
                color: PALETTE[project.types.length % PALETTE.length],
                items: t.items.map((it) => ({ ...it, id: newId() })),
              };
              commit((p) => ({ ...p, types: [...p.types, copy] }), 'Duplicate type');
              setEditingTypeId(copy.id);
            }}
            onClose={() => setEditingTypeId(null)}
            dirty={editingDirty}
            onCancel={() => {
              const snap = editSnapshot.current;
              if (snap && snap.id === editingType.id) {
                const before = JSON.parse(snap.json) as TakeoffType;
                commit((p) => ({ ...p, types: p.types.map((t) => (t.id === before.id ? before : t)) }), 'Cancel type edit');
              }
              setEditingTypeId(null);
            }}
          />
        ) : (
          <Inspector
            tab={tab}
            onTab={setTab}
            project={project}
            sheet={sheet}
            totals={totals}
            sheetTotals={sheetTotals}
            sections={qtySections}
            roomOf={roomOf}
            whereOf={whereOf}
            onShowType={showTypeOn}
            grouping={qtyGrouping}
            onGrouping={chooseGrouping}
            activity={activity}
            selectedId={selectedId}
            pickedIds={picked.map((m) => m.id)}
            litTypeId={litTypeId}
            onPickType={pickType}
            onSelect={setSelectedId}
            onDelete={deleteMeasurements}
            onRetype={(id, typeId) => commit((p) => ({ ...p, measurements: p.measurements.map((m) => (m.id === id ? { ...m, typeId } : m)) }), 'Change type')}
            onEditType={setEditingTypeId}
            onEditFinishes={() => setAiDialog('finishes')}
            onFindSimilar={(id) => void addSimilar(id)}
            onShow={(id) => {
              const m = project.measurements.find((x) => x.id === id);
              if (!m) return;
              if (m.sheetId !== sheetId) setSheetId(m.sheetId);
              setSelectedId(id);
              setMultiIds([]);
              setLitTypeId(null);
              setFocus((f) => ({ id, n: (f?.n ?? 0) + 1 }));
            }}
            onRename={(id, label) =>
              commit(
                (p) => ({ ...p, measurements: p.measurements.map((m) => (m.id === id ? { ...m, label: label || undefined } : m)) }),
                'Rename',
                `label:${id}`,
              )
            }
            canFindSimilar={!!page && !!sheet?.metersPerPoint && !busy}
          />
        )}
      </aside>

      {popover === 'scale' && sheet && (
        <Popover anchor={scaleButton} onClose={() => setPopover(null)} width={340} label="Drawing scale">
          <ScalePicker
            sheet={sheet}
            units={project.units}
            onPick={(label, mpp) => {
              updateSheet(sheet.id, { metersPerPoint: mpp, scaleLabel: label, scaleSource: 'preset' }, 'Scale');
              setPopover(null);
            }}
            onCalibrate={() => {
              setPopover(null);
              setTool('calibrate');
            }}
            onClear={() => {
              updateSheet(sheet.id, { metersPerPoint: null, scaleLabel: null, scaleSource: null }, 'Scale');
              setPopover(null);
            }}
            check={scaleCheck?.sheetId === sheet.id ? scaleCheck.result : 'reading'}
          />
        </Popover>
      )}
      {popover === 'projects' && (
        <Popover anchor={projectsButton} onClose={() => setPopover(null)} width={400} label="Projects">
          <ProjectsPanel
            currentId={project.id}
            persisted={persisted}
            folder={syncFolder ? folderLabel(syncFolder) : undefined}
            onOpen={(id) => {
              setPopover(null);
              void switchProject(id);
            }}
            onNew={() => {
              setPopover(null);
              // Same units as the project open now; they can be switched any time (More menu).
              void startNewProject(project.units);
            }}
            onDelete={(id) => void removeProject(id)}
            onRename={renameProject}
            onDuplicate={() => {
              setPopover(null);
              void duplicateProject();
            }}
            onSample={(n) => {
              setPopover(null);
              void openSampleModel(n);
            }}
            onOpenFolder={
              desktopApi?.linked && syncFolder
                ? () => {
                    setPopover(null);
                    void openFromFolder();
                  }
                : undefined
            }
            onSaveFile={() => {
              setPopover(null);
              void saveProjectFile();
            }}
            onOpenFile={() => {
              setPopover(null);
              projectFileInput.current?.click();
            }}
            onBackupAll={() => {
              setPopover(null);
              void backupAll();
            }}
          />
        </Popover>
      )}
      {popover === 'automate' && sheet && (
        <Popover anchor={automateButton} onClose={() => setPopover(null)} width={360} label="Automate">
          <div className="automate-menu" role="menu">
            {[
              {
                id: 'wholeset' as const,
                icon: 'sparkle' as const,
                title: 'Take off the whole set',
                text: 'Every tool on every sheet in one go: walls and rooms on each plan, doors, windows, finishes, ceilings, symbols, sprinklers, ductwork and piping, mechanical and electrical counts, keynotes and demolition. Then a list of what to check and the RFIs.',
                ready: project.sheets.length > 0,
              },
              {
                id: 'assemblies' as const,
                icon: 'sparkle' as const,
                title: sheet.aiAssemblies ? 'Assembly types (saved)' : 'Read assembly types',
                text: 'On an assembly schedule sheet: every wall, floor, roof and ceiling type becomes a takeoff type with its materials.',
                ready: !!page,
              },
              {
                id: 'walls' as const,
                icon: 'walls' as const,
                title: 'Wall takeoff',
                text: 'On a plan: measures every tagged wall on its centreline, by type.',
                ready: !!page && !!sheet.metersPerPoint,
              },
              {
                id: 'rooms' as const,
                icon: 'area' as const,
                title: 'Rooms',
                text: 'On a plan: fills every tagged room and adds it as a named area.',
                ready: !!page && !!sheet.metersPerPoint,
              },
              {
                id: 'doors' as const,
                icon: 'door' as const,
                title: 'Door tags',
                text: 'On a plan: counts every door tag (a number in an oval or hexagon) as Doors, each labelled by its number.',
                ready: !!page,
              },
              {
                id: 'windows' as const,
                icon: 'door' as const,
                title: 'Window tags',
                text: 'Every window, storefront, curtain wall and screen type tag (W1, CW2, SF1) on the floor plans, or on the elevations, counted by type.',
                ready: true,
              },
              {
                id: 'legend' as const,
                icon: 'count' as const,
                title: 'Read a legend',
                text: 'Box a symbols legend: each line becomes a takeoff type, and symbols drawn on the sheet are counted.',
                ready: !!page,
              },
              {
                id: 'symbols' as const,
                icon: 'count' as const,
                title: 'Count symbols',
                text: 'Every legend in the set is read and each symbol in it counted on every sheet it is for. Or click a symbol on the sheet to count it everywhere.',
                ready: true,
              },
              {
                id: 'ceilings' as const,
                icon: 'area' as const,
                title: 'Ceilings',
                text: 'Every reflected ceiling plan in the set: new ceiling, ceiling to demolish, and existing ceiling to remove and reinstate, from the ceiling grid drawn.',
                ready: true,
              },
              {
                id: 'sprinklers' as const,
                icon: 'count' as const,
                title: 'Fire sprinklers',
                text: 'Every sprinkler plan in the set: heads counted by kind, pipe measured by size, fittings and drops — the bill of materials.',
                ready: true,
              },
              {
                id: 'runs' as const,
                icon: 'walls' as const,
                title: 'Ductwork and piping',
                text: 'Every mechanical, plumbing and electrical plan drawn with CAD layers: ductwork by size, piping and conduit by service, removals off the demolition layers.',
                ready: true,
              },
              {
                id: 'trades' as const,
                icon: 'count' as const,
                title: 'Mechanical and electrical counts',
                text: 'Devices, light fixtures by type, plumbing fixtures, equipment and grilles on the trade plans, from their legends and schedules. Existing work to stay is left out.',
                ready: true,
              },
              {
                id: 'keynotes' as const,
                icon: 'list' as const,
                title: 'Keynotes and demolition',
                text: 'Every keynote counted where it is tagged; on demolition plans, flooring and ceilings to remove measured by room and walls drawn dashed measured.',
                ready: true,
              },
              {
                id: 'finishes' as const,
                icon: 'list' as const,
                title: 'Room finishes',
                text: 'Floor, base, walls and ceiling for every room, typed in or read from the finish schedule.',
                ready: true,
              },
            ].map((a) => (
              <button
                key={a.id}
                role="menuitem"
                className="automate-item"
                disabled={!a.ready}
                onClick={() => {
                  setPopover(null);
                  if (a.id === 'wholeset')
                    void takeOffEverything().catch((e) => setToast({ text: `Something went wrong: ${e instanceof Error ? e.message : String(e)}`, undo: false }));
                  else if (a.id === 'doors') void countDoorTags();
                  else if (a.id === 'sprinklers') void automateSprinklers();
                  else if (a.id === 'windows') void automateWindows();
                  else if (a.id === 'symbols') void automateSymbols();
                  else if (a.id === 'ceilings') void automateCeilings();
                  else if (a.id === 'runs') void runAutomation('Ductwork and piping', () => runsTakeoff(projectRef.current!, setAccess()));
                  else if (a.id === 'trades') void runAutomation('Mechanical and electrical counts', () => tradesTakeoff(projectRef.current!, setAccess()));
                  else if (a.id === 'keynotes') void runAutomation('Keynotes and demolition', () => keynotesTakeoff(projectRef.current!, setAccess(), maxOpening));
                  else if (a.id === 'legend') {
                    setLegendPick(true);
                    setTool('symbol');
                  } else setAiDialog(a.id);
                }}
              >
                <span className="automate-icon">
                  <Icon name={a.icon} size={18} />
                </span>
                <span className="automate-text">
                  <span className="automate-title">{a.title}</span>
                  <span className="automate-desc">{a.ready ? a.text : 'Set this sheet’s scale first.'}</span>
                </span>
              </button>
            ))}
          </div>
        </Popover>
      )}
      {popover === 'copy' && sheet && (
        <Menu
          anchor={moreButton}
          onClose={() => setPopover(null)}
          label="Copy takeoffs to"
          groups={[
            project.sheets
              .filter((x) => x.id !== sheet.id && Math.abs(x.width - sheet.width) < 1 && Math.abs(x.height - sheet.height) < 1)
              .map((x) => ({
                label: `Copy to ${x.name}`,
                hint: x.metersPerPoint ? x.scaleLabel ?? '' : 'no scale',
                onSelect: () => copyTakeoffsTo(x),
              })),
          ].filter((g) => g.length)}
        />
      )}
      {popover === 'newtype' && (
        <Menu
          anchor={newTypeButton}
          onClose={() => setPopover(null)}
          label="New takeoff type"
          groups={[
            [
              { label: 'Blank type', onSelect: addType },
              { label: 'From the library…', hint: 'Ceilings, flooring, paint…', onSelect: () => setAiDialog('library') },
            ],
            otherProjects.slice(0, 8).map((o) => ({ label: `Types from ${o.name}`, onSelect: () => void importTypes(o.id) })),
          ].filter((g) => g.length)}
        />
      )}
      {moveMenu && (
        <Menu
          anchor={moveMenu.anchor}
          onClose={() => setMoveMenu(null)}
          label="Move to group"
          groups={[
            (project.groups ?? []).map((g) => ({
              label: g.name,
              hint: project.types.find((t) => t.id === moveMenu.typeId)?.groupId === g.id ? 'In this group' : undefined,
              onSelect: () => moveToGroup(moveMenu.typeId, g.id),
            })),
            [
              ...(project.types.find((t) => t.id === moveMenu.typeId)?.groupId ? [{ label: 'No group', onSelect: () => moveToGroup(moveMenu.typeId, undefined) }] : []),
              { label: 'New group…', onSelect: () => void newGroup([moveMenu.typeId]) },
            ],
          ].filter((g) => g.length)}
        />
      )}
      {popover === 'export' && (
        <Menu
          anchor={exportButton}
          onClose={() => setPopover(null)}
          label="Export"
          groups={[
            [
              { label: 'Excel workbook', hint: 'Quantities and materials', onSelect: () => void exportExcel() },
              { label: 'Marked-up PDF', hint: 'Drawings with takeoffs', onSelect: () => void exportMarkup() },
            ],
          ]}
        />
      )}
      {popover === 'more' && (
        <Menu
          anchor={moreButton}
          onClose={() => setPopover(null)}
          label="More"
          groups={[
            [
              { label: 'Explore drawing…', hint: 'Experimental', onSelect: () => setExploreOpen(true) },
              { label: 'Files…', hint: 'Add, remove, reorder', onSelect: () => setFilesOpen(true) },
              { label: 'History', hint: 'Every change', onSelect: () => setTab('history') },
              { label: 'Quick start', onSelect: () => setAiDialog('help') },
              { label: 'Keyboard shortcuts', onSelect: () => setAiDialog('shortcuts') },
              ...(page && sheet ? [{ label: 'Save sheet as image…', hint: 'With takeoffs', onSelect: () => void saveSheetImage() }] : []),
              ...(project.sheets.length ? [{ label: 'Name sheets from title blocks', hint: 'Number and title', onSelect: () => void autoNameSheets() }] : []),
              ...(page && project.sheets.length ? [{ label: 'Number sheets by hand…', hint: 'Mark the spot once', onSelect: () => startNumberPick('number') }] : []),
              ...(sheet
                ? [
                    {
                      label: sheet.done ? 'Mark this sheet not done' : 'Mark this sheet done',
                      hint: 'Track progress',
                      onSelect: () => updateSheet(sheet.id, { done: sheet.done ? undefined : true }, sheet.done ? `Reopen ${sheet.name}` : `${sheet.name} done`),
                    },
                    { label: sheet.repeat ? `Counts ×${sheet.repeat}…` : 'Count this sheet ×N…', hint: 'Typical floors', onSelect: () => void setRepeat(sheet) },
                  ]
                : []),
              ...(previousRevision ? [{ label: 'Compare with previous revision', onSelect: () => void compareRevision() }] : []),
              ...(sheet && project.measurements.some((m) => m.sheetId === sheet.id)
                ? [{ label: 'Copy takeoffs to another sheet…', hint: 'Typical floors', onSelect: () => setTimeout(() => setPopover('copy'), 0) }]
                : []),
              ...(project.sheets.some((x) => /^Page \d+$/.test(x.name))
                ? [
                    { label: 'Read scanned title blocks', hint: 'OCR, offline', onSelect: () => void ocrSheetNames() },
                    { label: 'Name sheets with AI…', hint: 'Sheets with no text', onSelect: () => void nameSheetsWithAi() },
                  ]
                : []),
              ...(canUseServiceWorker() && !isInstalled() ? [{ label: 'Install as an app…', onSelect: () => void installApp() }] : []),
              ...(isHosted ? [] : [{ label: 'AI settings…', onSelect: () => setAiDialog('settings') }]),
              ...(desktopApi?.mcp ? [{ label: 'Connect AI (Claude, Codex)…', hint: 'MCP', onSelect: () => setAiDialog('connect') }] : []),
              {
                label: project.units === 'metric' ? 'Switch to imperial (ft, SF)…' : 'Switch to metric (m, m²)…',
                hint: `Now ${project.units}`,
                onSelect: () => void switchUnits(project.units === 'metric' ? 'imperial' : 'metric'),
              },
              ...(desktopApi
                ? syncFolder
                  ? [
                      { label: 'Show this project’s folder', hint: 'Drawings and takeoffs', onSelect: () => void revealProjectFolder() },
                      { label: 'Show projects folder', hint: folderLabel(syncFolder), onSelect: () => void desktopApi!.revealFolder() },
                      { label: 'Change projects folder…', onSelect: () => void chooseProjectsFolder() },
                      ...(desktopApi.linked
                        ? [
                            { label: 'Open a project from a folder…', hint: 'Shared or local', onSelect: () => void openFromFolder() },
                            ...(linkedFolders.has(project.id ?? '')
                              ? []
                              : [{ label: 'Share this project through a folder…', hint: 'OneDrive, Dropbox…', onSelect: () => void shareProjectFolder() }]),
                          ]
                        : []),
                    ]
                  : [{ label: 'Keep projects in iCloud Drive…', hint: 'Other computer', onSelect: () => void chooseProjectsFolder() }]
                : []),
            ],
            project.docs.map((d) => ({ label: `Remove ${d.name}…`, danger: true, onSelect: () => void removeDrawings(d.id) })),
            [
              {
                label: 'Use these types for new projects',
                hint: `${project.units}`,
                onSelect: async () => {
                  await saveStarterTypes(project.units, project.types);
                  setToast({ text: `New ${project.units} projects will start with these ${project.types.length} types`, undo: false });
                },
              },
              {
                label: 'Reset types for new projects',
                onSelect: async () => {
                  await clearStarterTypes();
                  setToast({ text: 'New projects will start with the built-in types', undo: false });
                },
              },
            ],
            [
              { label: 'Projects…', onSelect: () => setPopover('projects') },
              { label: 'Save project to file…', onSelect: () => void saveProjectFile() },
              { label: 'Open project file…', onSelect: () => projectFileInput.current?.click() },
              {
                label: scoringOn() ? 'Hide bid workbook scoring' : 'Show bid workbook scoring',
                hint: 'Estimators',
                onSelect: () => {
                  const on = !scoringOn();
                  setScoringOn(on);
                  setToast({ text: on ? 'Wall takeoff and assembly reading can now be scored against a bid workbook.' : 'Bid workbook scoring hidden.', undo: false });
                },
              },
            ],
          ].filter((g) => g.length)}
        />
      )}

      {aiDialog === 'walls' && page && sheet && (
        <WallTakeoffDialog
          page={page}
          doc={pdfs.get(sheet.docId)}
          others={[...pdfs.values()]}
          sheet={sheet}
          units={project.units}
          types={project.types}
          earlier={project.measurements.filter((m) => m.sheetId === sheet.id && m.source === 'walls').length}
          palette={PALETTE}
          // This drawing file's schedules first: another building's WE1 may be a different wall.
          legend={wallLegendFor(project, sheet)}
          maxOpening={maxOpening}
          onApply={(r) => commit(applyWalls(sheet.id, r), 'Wall takeoff')}
          onClose={() => setAiDialog(null)}
        />
      )}
      {aiDialog === 'rooms' && page && sheet && (
        <RoomsDialog
          page={page}
          doc={pdfs.get(sheet.docId)}
          others={[...pdfs.values()]}
          sheet={sheet}
          units={project.units}
          types={project.types}
          earlier={project.measurements.filter((m) => m.sheetId === sheet.id && m.source === 'rooms').length}
          palette={PALETTE}
          maxOpening={maxOpening}
          onApply={(r) => commit(applyRooms(sheet.id, r), 'Room takeoff')}
          onClose={() => setAiDialog(null)}
        />
      )}
      {symbolTallies && (
        <SymbolCountDialog
          tallies={symbolTallies}
          sheetName={(id) => project.sheets.find((x) => x.id === id)?.name ?? ''}
          existing={project.types}
          onClose={() => setSymbolTallies(null)}
          onPick={startSymbolPick}
          onAdd={(choices) => {
            setSymbolTallies(null);
            addSymbolTypes(choices);
          }}
        />
      )}
      {aiDialog === 'legend' && legend && (
        <LegendDialog
          sheetName={project.sheets.find((x) => x.id === legend.sheetId)?.name ?? ''}
          rows={legend.rows}
          onClose={() => {
            setAiDialog(null);
            setLegend(null);
          }}
          multiSheet={project.sheets.length > 1}
          // Only types in use: an unused starter W1 counts nothing twice.
          existing={project.types.filter((t) => project.measurements.some((m) => m.typeId === t.id || Object.values(m.finishes ?? {}).includes(t.id)))}
          onAdd={(choices, everywhere) => {
            setAiDialog(null);
            setLegend(null);
            addLegendTypes(legend.sheetId, choices, everywhere);
          }}
        />
      )}
      {sheetPick && (
        <SheetPickDialog
          title={sheetPick.title}
          intro={sheetPick.intro}
          rows={sheetPick.rows}
          onClose={() => setSheetPick(null)}
          onAdd={(ids) => {
            setSheetPick(null);
            sheetPick.onAdd(ids);
          }}
        />
      )}
      {aiDialog === 'library' && (
        <TypeLibraryDialog
          units={project.units}
          existing={new Set(project.types.map((t) => t.name))}
          onClose={() => setAiDialog(null)}
          onAdd={(types) => {
            setAiDialog(null);
            commit((p) => ({ ...p, types: [...p.types, ...types] }), 'Type library');
            setActiveTypeId(types[0].id);
            setToast({ text: `Added ${types.length} type${types.length === 1 ? '' : 's'}. Select one to change its materials.`, undo: true });
          }}
        />
      )}
      {aiDialog === 'finishes' && (
        <RoomFinishesDialog
          project={project}
          palette={PALETTE}
          getPage={async (s) => (await pdfs.get(s.docId)?.getPage(s.page)) ?? null}
          onApply={({ types, finishes, ceilingHeights, wallShares }) =>
            commit(
              (p) => ({
                ...p,
                types: [...p.types, ...types],
                measurements: p.measurements.map((m) =>
                  finishes.has(m.id) || ceilingHeights.has(m.id) || wallShares?.has(m.id)
                    ? {
                        ...m,
                        ...(finishes.has(m.id) ? { finishes: finishes.get(m.id) } : {}),
                        ...(ceilingHeights.has(m.id) ? { ceilingHeight: ceilingHeights.get(m.id) } : {}),
                        ...(wallShares?.has(m.id) ? { wallShares: wallShares.get(m.id) } : {}),
                      }
                    : m,
                ),
              }),
              'Room finishes',
            )
          }
          onFindRooms={page && sheet?.metersPerPoint ? () => setAiDialog('rooms') : undefined}
          onClose={() => setAiDialog(null)}
        />
      )}
      {aiDialog === 'assemblies' && page && sheet && (
        <AiAssembliesDialog
          page={page}
          sheet={sheet}
          units={project.units}
          existingTypes={project.types}
          onApply={(incoming) =>
            commit((p) => {
              const byId = new Map(incoming.map((t) => [t.id, t]));
              const kept = p.types.map((t) => byId.get(t.id) ?? t);
              const added = incoming.filter((t) => !p.types.some((x) => x.id === t.id));
              return { ...p, types: [...kept, ...added] };
            }, 'Assembly types')
          }
          onSaveResult={(result) => updateSheet(sheet.id, { aiAssemblies: result }, 'Assembly types')}
          onClose={() => setAiDialog(null)}
          onOpenSettings={() => setAiDialog('settings')}
        />
      )}
      {aiDialog === 'settings' && <AiSettingsDialog onClose={() => setAiDialog(null)} />}
      {aiDialog === 'shortcuts' && <ShortcutsDialog onClose={() => setAiDialog(null)} />}
      {wholeSetReport && (
        <div className="modal-backdrop" onClick={() => setWholeSetReport(null)}>
          <div className="modal" role="dialog" aria-label="Whole set takeoff" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 720 }}>
            <div className="panel-head">
              <h3>Whole set takeoff</h3>
              <button onClick={() => setWholeSetReport(null)} autoFocus>
                Done
              </button>
            </div>
            <pre style={{ whiteSpace: 'pre-wrap', fontSize: 12, maxHeight: '60vh', overflow: 'auto', margin: 0 }}>{wholeSetReport.text}</pre>
            <div className="row-actions" style={{ marginTop: 12 }}>
              <button disabled={!wholeSetReport.rfis} onClick={() => void navigator.clipboard.writeText(wholeSetReport.rfis).then(() => setToast({ text: 'RFIs copied', undo: false }))}>
                Copy RFIs
              </button>
              <button onClick={() => void navigator.clipboard.writeText(wholeSetReport.text).then(() => setToast({ text: 'Report copied', undo: false }))}>Copy report</button>
              <span className="muted">Undo removes everything it added.</span>
            </div>
          </div>
        </div>
      )}
      {aiDialog === 'connect' && desktopApi?.mcp && <ConnectAiDialog mcp={desktopApi.mcp} onClose={() => setAiDialog(null)} />}
      {aiDialog === 'help' && <QuickStartDialog onClose={() => setAiDialog(null)} />}
      {comparison && (
        <div
          className="modal-backdrop"
          onClick={() => {
            setComparison(null);
          }}
        >
          <div className="modal compare" role="dialog" aria-label="Compare revisions" onClick={(e) => e.stopPropagation()}>
            <div className="panel-head">
              <h3>{comparison.name}: what changed</h3>
              <div className="button-row">
                <button onClick={() => void saveOutput(`${comparison.name} - changes.png`, comparison.blob)}>Save image</button>
                <button
                  onClick={() => setComparison(null)}
                >
                  Close
                </button>
              </div>
            </div>
            <p className="muted">
              <span className="swatch removed" /> Only on the previous revision <span className="swatch added" /> Only on this one{' '}
              <span className="swatch same" /> On both
            </p>
            <div className="compare-image">
              <img src={comparison.url} alt={`Changes on ${comparison.name}`} />
            </div>
          </div>
        </div>
      )}
      {sheetNumbers && (
        <SheetNumbersDialog
          rows={sheetNumbers.rows}
          hasTitle={sheetNumbers.hasTitle}
          onClose={() => setSheetNumbers(null)}
          onPickTitle={() => {
            setSheetNumbers(null);
            startNumberPick('title');
          }}
          onApply={(rows) => {
            setSheetNumbers(null);
            const byId = new Map(rows.map((r) => [r.sheetId, r]));
            commit(
              (p) => ({
                ...p,
                sheets: p.sheets.map((s) => {
                  const r = byId.get(s.id);
                  return r ? { ...s, name: r.number.trim(), ...(r.title?.trim() ? { title: r.title.trim() } : {}) } : s;
                }),
              }),
              'Number sheets',
            );
            setToast({ text: `Renamed ${rows.length} sheet${rows.length === 1 ? '' : 's'}`, undo: true });
          }}
        />
      )}
      {folderSetup && (
        <div className="modal-backdrop">
          <div className="modal folder-setup" role="dialog" aria-label="Projects folder">
            <div className="welcome-icon">
              <Icon name="doc" size={28} />
            </div>
            <h3>{folderSetup.missing ? 'Your projects folder can’t be found' : 'Where should your projects live?'}</h3>
            {folderSetup.missing ? (
              <p className="muted">
                {folderLabel(folderSetup.missing)} isn’t there. If it’s in iCloud Drive, check iCloud is signed in on this computer, then quit and
                reopen Takeoff AI. Or choose the folder again.
              </p>
            ) : (
              <p className="muted">
                Each project gets its own folder there, holding its drawings and takeoffs, saved as you work. Use iCloud Drive to open the same
                projects on your other computer.
              </p>
            )}
            <div className="folder-setup-actions">
              <button className="primary large" onClick={() => void chooseProjectsFolder(true)}>
                Use {folderLabel(folderSetup.suggested)}
              </button>
              <button onClick={() => void chooseProjectsFolder()}>Choose another folder…</button>
            </div>
            {!folderSetup.iCloud && (
              <p className="field-hint">iCloud Drive isn’t set up on this computer, so the default is your Documents folder.</p>
            )}
          </div>
        </div>
      )}
      <DialogHost />
    </div>
  );
}

/** What a selection holds, by type: "DOWNLIGHT ×8 · W1 ×4", the largest first. */
function pickedSummary(picked: Measurement[], types: TakeoffType[]): string {
  const n = new Map<string, number>();
  for (const m of picked) n.set(m.typeId, (n.get(m.typeId) ?? 0) + 1);
  const parts = [...n]
    .sort((a, b) => b[1] - a[1])
    .map(([id, k]) => `${(types.find((t) => t.id === id)?.name ?? 'Unknown').split(' – ')[0]} ×${k}`);
  return parts.length > 3 ? `${parts.slice(0, 3).join(' · ')} · +${parts.length - 3} more` : parts.join(' · ');
}

function toolHint(tool: Tool, type: TakeoffType | null, sheet: Sheet | null): string {
  if (sheet && !sheet.metersPerPoint && tool !== 'calibrate' && tool !== 'box') return 'Set this sheet’s scale before measuring';
  switch (tool) {
    case 'select':
      return 'Click a takeoff to select it · Delete removes it';
    case 'box':
      return 'Drag left to right for what’s inside, right to left for what it touches';
    case 'measure':
      if (!type) return 'Choose a takeoff type on the left';
      if (type.kind === 'count') return `Click each ${type.name.split(' – ')[0]} to count it`;
      if (type.kind === 'area') return 'Click points · Double-click or Return to finish · Hold still 2 s, then drag for a rectangle · Esc cancels';
      return 'Click points · Double-click or Return to finish · Shift keeps lines straight · Esc cancels';
    case 'calibrate':
      return 'Click both ends of a dimension you know, then type its length';
    case 'trace':
      if (type?.kind !== 'linear') return 'Choose a length type on the left';
      return 'Click a drawn line · its whole run in that pen is measured, round corners and across dash gaps';
    case 'symbol':
      if (type?.kind !== 'count') return 'Choose a count type on the left';
      return 'Drag a box around one symbol · every copy on this sheet is counted, turned or not';
    case 'cutout':
      return 'Draw the hole inside the selected area · Double-click or Return to finish · Hold still 2 s, then drag for a rectangle';
    case 'fill':
      if (type?.kind !== 'area') return 'Choose an area type on the left';
      return 'Click inside a room · Shift-click the next space to join it · Hold still 2 s, then drag for a rectangle';
  }
}
