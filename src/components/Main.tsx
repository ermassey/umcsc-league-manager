import React from 'react';
import MainWeekView from "./MainWeekView"
import MenuBar from "./MenuBar"
import {Week} from "../logic/Week"
import PlayerSelect from "./PlayerSelect"
import LiveScoringScreen from "./LiveScoringScreen"
import SettingsScreen from "./SettingsScreen"
import PoolTablesScreen from "./PoolTablesScreen"
import {getBackupJSON} from "../logic/FileHandler"
import EditPlayerBox from "./EditPlayerBox"
import {Player, PlayingState} from "../logic/Player"
import Game from "../logic/Game"
import update from "immutability-helper"
import {AppSettings} from "../logic/AppSettings"
import {
    getAvailableTable,
    reconcileTableAssignments,
    resetSkippedMatches,
    skipQueuedMatch
} from "../logic/TableAssignments"
import {GAME_PROGRESS_ANIMATION_DURATION_MS} from "./GameBox"
import "../styles/Theme.css"
import "../styles/Redesign.css"

import {
    Navigate,
    Route, 
    Routes,
    useLocation,
    useNavigate
} from "react-router-dom"
import type {NavigateFunction} from "react-router-dom"


type MainProps = {
    inweek: Week
    settings: AppSettings
    navigate: NavigateFunction
    locationSearch: string
}
type MainState = {
    week: Week
    settings: AppSettings
    editPlayer: number | null
    showFinishConfirmation: boolean
    showCancelRoundConfirmation: boolean
    showPlayerRemovalConfirmation: boolean
    pendingPlayerRemovalId: number | null
    cancelRoundConfirmationText: string
    settingsSaveError: string | null
    tableAssignmentMessage: string | null
    tableAssignmentMessageRevision: number
}

type PendingPlayerStateChange = {
    playerID: number;
    state: PlayingState;
    resolve: (applied: boolean) => void;
}

class Main extends React.Component<MainProps, MainState> {
    state: MainState;
    sinceBackup: Date;
    pendingPlayerStateChange: PendingPlayerStateChange | null = null;
    finishingWeek = false;
    progressAnimationSyncKey = 0;
    progressAnimationDelay = "0ms";

    constructor(props: MainProps) {
        super(props)
        this.state = {
            week: this.props.inweek,
            settings: this.props.settings,
            editPlayer: null,
            showFinishConfirmation: false,
            showCancelRoundConfirmation: false,
            showPlayerRemovalConfirmation: false,
            pendingPlayerRemovalId: null,
            cancelRoundConfirmationText: "",
            settingsSaveError: null,
            tableAssignmentMessage: null,
            tableAssignmentMessageRevision: 0
        }
        this.sinceBackup = new Date();

        this.changeScore = this.changeScore.bind(this);
        this.setGameInProgress = this.setGameInProgress.bind(this);
        this.updateAppSettings = this.updateAppSettings.bind(this);
        this.reconcileAndBackup = this.reconcileAndBackup.bind(this);
        this.ensureTableQueues = this.ensureTableQueues.bind(this);
        this.startTableMatch = this.startTableMatch.bind(this);
        this.skipTableMatch = this.skipTableMatch.bind(this);
        this.completeTableMatch = this.completeTableMatch.bind(this);
        this.changePlayingState = this.changePlayingState.bind(this);
        this.generateRound = this.generateRound.bind(this);
        this.onWeekEnd = this.onWeekEnd.bind(this);
        this.cancelFinishWeek = this.cancelFinishWeek.bind(this);
        this.confirmFinishWeek = this.confirmFinishWeek.bind(this);
        this.requestCancelCurrentRound = this.requestCancelCurrentRound.bind(this);
        this.closeCancelRoundConfirmation = this.closeCancelRoundConfirmation.bind(this);
        this.confirmCancelCurrentRound = this.confirmCancelCurrentRound.bind(this);
        this.onCancelRoundConfirmationChange = this.onCancelRoundConfirmationChange.bind(this);
        this.cancelPlayerRemoval = this.cancelPlayerRemoval.bind(this);
        this.confirmPlayerRemoval = this.confirmPlayerRemoval.bind(this);
        this.downloadCSV = this.downloadCSV.bind(this);
        this.downloadPlayByPlay = this.downloadPlayByPlay.bind(this);
        this.restoreFromBackup = this.restoreFromBackup.bind(this);
        this.playerChanged = this.playerChanged.bind(this);
        this.addGame = this.addGame.bind(this);
        this.handleKeyboardShortcut = this.handleKeyboardShortcut.bind(this);
        this.dismissTableAssignmentMessage = this.dismissTableAssignmentMessage.bind(this);
    }

    componentDidMount() {
        window.addEventListener("keydown", this.handleKeyboardShortcut, true);
    }

    componentWillUnmount() {
        window.removeEventListener("keydown", this.handleKeyboardShortcut, true);
        this.pendingPlayerStateChange?.resolve(false);
        this.pendingPlayerStateChange = null;
    }

    handleKeyboardShortcut(event: KeyboardEvent) {
        if (!event.ctrlKey || event.altKey || event.metaKey || event.shiftKey || event.repeat) {
            return;
        }

        const key = event.key.toLowerCase();
        if (key === "m" || key === "w") {
            event.preventDefault();
            this.updateAppSettings({
                ...this.state.settings,
                colorTheme: key === "m" ? "purple" : "red",
                menuLogo: key === "m" ? "default" : "wpc"
            });
            return;
        }

        if (key === "f") {
            const searchInput = document.getElementById("player-search-input") ??
                document.getElementById("main-player-search-input");
            if (searchInput instanceof HTMLInputElement && !searchInput.disabled) {
                event.preventDefault();
                searchInput.focus();
                searchInput.select();
            }
        }
    }

    restoreFromBackup() {
        getBackupJSON()
        .then(jsonData => {
            if (jsonData !== null) {
                return Week.fromBackup(jsonData)
            } else {
                throw new Error("Something went wrong when generating the player list");
            }})
        .then(week => {
            let unassignedGames: Game[] = [];
            if (this.state.settings.poolTablesEnabled) {
                unassignedGames = reconcileTableAssignments(week, this.state.settings);
            }
            if (this.state.settings.syncGameAnimations) {
                this.syncProgressAnimations();
            }
            this.setState({
                week,
                tableAssignmentMessage: this.getUnassignedTableMessage(unassignedGames),
                tableAssignmentMessageRevision: this.state.tableAssignmentMessageRevision + 1
            }, () => this.backup());
        })
    }

    getUnassignedTableMessage(games: Game[]): string | null {
        return games.length > 0
            ? `${games.length} in-progress game(s) could not be assigned to a pool table:\n${games
                .map(game => `Round ${game.round}, Game ${game.gameno}: ${game.players[0].name} vs ${game.players[1].name}`)
                .join("\n")}\nReview table assignments in Layout View.`
            : null;
    }

    dismissTableAssignmentMessage() {
        this.setState({tableAssignmentMessage: null});
    }

    syncProgressAnimations() {
        this.progressAnimationSyncKey++;
        this.progressAnimationDelay = `${-(Date.now() % GAME_PROGRESS_ANIMATION_DURATION_MS)}ms`;
    }

    changePlayingState(playerID: number, state: PlayingState): boolean | Promise<boolean> {
        if (this.pendingPlayerStateChange) {
            return false;
        }

        const applied = this.state.week.setPlayerPlayingState(
            playerID,
            state,
            this.state.settings.dynamicMatchPairing
        );
        if (!applied) {
            return new Promise(resolve => {
                this.pendingPlayerStateChange = {playerID, state, resolve};
                this.setState({
                    showPlayerRemovalConfirmation: true,
                    pendingPlayerRemovalId: playerID
                });
            });
        }

        this.setState({week: this.state.week}, () => this.savePlayers());
        return true;
    }

    cancelPlayerRemoval() {
        const pending = this.pendingPlayerStateChange;
        this.pendingPlayerStateChange = null;
        this.setState({
            showPlayerRemovalConfirmation: false,
            pendingPlayerRemovalId: null
        }, () => pending?.resolve(false));
    }

    confirmPlayerRemoval() {
        const pending = this.pendingPlayerStateChange;
        if (!pending) {
            return;
        }

        const applied = this.state.week.setPlayerPlayingState(
            pending.playerID,
            pending.state,
            this.state.settings.dynamicMatchPairing,
            true
        );
        if (!applied) {
            throw new Error("The confirmed player removal could not be applied.");
        }

        this.pendingPlayerStateChange = null;
        this.setState({
            week: this.state.week,
            showPlayerRemovalConfirmation: false,
            pendingPlayerRemovalId: null,
            tableAssignmentMessage: null
        }, () => {
            this.savePlayers();
            pending.resolve(true);
        });
    }

    changeScore(roundno: number, gameno: number, upperScore?: number | null, lowerScore?: number | null) {
        if (this.state.week.finalized) {
            return;
        }

        const currentGame = this.state.week.rounds[roundno]?.games[gameno];
        const nextUpperScore = upperScore === undefined ? currentGame?.scores[0] ?? null : upperScore;
        const nextLowerScore = lowerScore === undefined ? currentGame?.scores[1] ?? null : lowerScore;
        const stopInProgress = nextUpperScore !== null && nextLowerScore !== null &&
            nextUpperScore !== nextLowerScore;
        const completedTableIds = stopInProgress && currentGame?.assignedTableId
            ? [currentGame.assignedTableId]
            : [];
        const progressUpdate = stopInProgress
            ? {
                isPlaying: {$set: false},
                assignedTableId: {$set: null}
            }
            : {};

        if (upperScore !== undefined && lowerScore !== undefined) {
            this.setState(update(this.state, {
                week: {
                    rounds: {
                        [roundno]: {
                            games: {
                                [gameno]: {
                                    ...progressUpdate,
                                    scores: {
                                        [0]: {$set: upperScore},
                                        [1]: {$set: lowerScore}},
            }}}}}}), () => this.reconcileAndBackup(completedTableIds, stopInProgress))
        } 
        else if (upperScore !== undefined) {
            this.setState(update(this.state, {
                week: {
                    rounds: {
                        [roundno]: {
                            games: {
                                [gameno]: {
                                    ...progressUpdate,
                                    scores: {
                                        [0]: {$set: upperScore}},
            }}}}}}), () => this.reconcileAndBackup(completedTableIds, stopInProgress))
        } 
        else if (lowerScore !== undefined) {
            this.setState(update(this.state, {
                week: {
                    rounds: {
                        [roundno]: {
                            games: {
                                [gameno]: {
                                    ...progressUpdate,
                                    scores: {
                                        [1]: {$set: lowerScore}},
            }}}}}}), () => this.reconcileAndBackup(completedTableIds, stopInProgress))
        }
    }

    reconcileAndBackup(preferredTableIds: string[] = [], resetQueueCycle = false) {
        let unassignedGames: Game[] = [];
        if (this.state.settings.poolTablesEnabled) {
            if (resetQueueCycle) {
                resetSkippedMatches(this.state.week);
            }
            unassignedGames = reconcileTableAssignments(this.state.week, this.state.settings, preferredTableIds);
        }
        this.setState({
            week: this.state.week,
            tableAssignmentMessage: this.getUnassignedTableMessage(unassignedGames),
            tableAssignmentMessageRevision: this.state.tableAssignmentMessageRevision + 1
        }, () => this.backup());
    }

    ensureTableQueues() {
        this.reconcileAndBackup();
    }

    getGameLocation(game: Game): {roundIndex: number; gameIndex: number} | null {
        for (let roundIndex = 0; roundIndex < this.state.week.rounds.length; roundIndex++) {
            const gameIndex = this.state.week.rounds[roundIndex].games.indexOf(game);
            if (gameIndex >= 0) {
                return {roundIndex, gameIndex};
            }
        }
        return null;
    }

    startTableMatch(game: Game) {
        const location = this.getGameLocation(game);
        if (location) {
            this.setGameInProgress(location.roundIndex, location.gameIndex, true);
        }
    }

    skipTableMatch(game: Game, tableId: string) {
        if (this.state.week.finalized) {
            return;
        }
        const unassignedGames = skipQueuedMatch(this.state.week, this.state.settings, game, tableId);
        if (unassignedGames === null) {
            return;
        }
        this.setState({
            week: this.state.week,
            tableAssignmentMessage: this.getUnassignedTableMessage(unassignedGames),
            tableAssignmentMessageRevision: this.state.tableAssignmentMessageRevision + 1
        }, () => this.backup());
    }

    completeTableMatch(game: Game, scores: [number, number]) {
        const location = this.getGameLocation(game);
        if (location) {
            this.changeScore(location.roundIndex, location.gameIndex, scores[0], scores[1]);
        }
    }

    setGameInProgress(roundno: number, gameno: number, isPlaying: boolean) {
        if (this.state.week.finalized) {
            return;
        }

        const round = this.state.week.rounds[roundno];
        const game = round?.games[gameno];
        if (!game || game.isFinished() || game.isPlaying === isPlaying) {
            return;
        }

        if (isPlaying) {
            const table = getAvailableTable(this.state.week, this.state.settings, game);
            if (this.state.settings.poolTablesEnabled && table === null) {
                const hasActiveTable = this.state.settings.poolTables.some(poolTable => poolTable.active);
                this.setState({
                    tableAssignmentMessage: hasActiveTable
                        ? "All active pool tables are in use. Stop or complete a match before starting another."
                        : "No active pool tables are configured. Activate a table in Settings before starting a match.",
                    tableAssignmentMessageRevision: this.state.tableAssignmentMessageRevision + 1
                });
                return;
            }
            if (this.state.settings.syncGameAnimations) {
                this.syncProgressAnimations();
            }
            game.isPlaying = true;
            game.assignedTableId = table?.id ?? null;
            this.setState({week: this.state.week, tableAssignmentMessage: null}, () => this.reconcileAndBackup());
        } else {
            if (this.state.settings.syncGameAnimations) {
                this.syncProgressAnimations();
            }
            const previousTableId = game.assignedTableId;
            game.isPlaying = false;
            game.assignedTableId = null;
            this.setState({week: this.state.week, tableAssignmentMessage: null}, () =>
                this.reconcileAndBackup(previousTableId ? [previousTableId] : [])
            );
        }
    }

    updateAppSettings(settings: AppSettings): boolean {
        const occupiedTableIds = new Set(
            this.state.week.rounds
                .flatMap(round => round.games)
                .flatMap(game =>
                    game.isPlaying && !game.isFinished() && game.assignedTableId
                        ? [game.assignedTableId]
                        : []
                )
        );
        for (const table of this.state.settings.poolTables) {
            if (!occupiedTableIds.has(table.id)) {
                continue;
            }
            const updatedTable = settings.poolTables.find(item => item.id === table.id);
            if (!updatedTable || updatedTable.number !== table.number) {
                this.setState({settingsSaveError: `Table ${table.number} cannot be renumbered or removed while a game is assigned to it.`});
                return false;
            }
        }

        if (settings.syncGameAnimations !== this.state.settings.syncGameAnimations &&
            settings.syncGameAnimations) {
            this.syncProgressAnimations();
        }

        const unassignedGames = settings.poolTablesEnabled
            ? reconcileTableAssignments(this.state.week, settings)
            : [];
        this.setState({
            settings,
            week: this.state.week,
            settingsSaveError: null,
            tableAssignmentMessage: this.getUnassignedTableMessage(unassignedGames),
            tableAssignmentMessageRevision: this.state.tableAssignmentMessageRevision + 1
        }, () => {
            window.filesys.saveSettings(JSON.stringify(settings)).catch((error: unknown) => {
                console.error("Could not save app settings", error);
                this.setState({settingsSaveError: "Settings could not be saved. Check the application data folder and try again."});
            });
            this.backup();
        });
        return true;
    }

    addGame(roundno: number, p1: Player, p2: Player) {
        if (this.state.week.finalized) {
            return;
        }

        const round = this.state.week.rounds[roundno-1]
        const gamenum = round.getHighestGameNo() + 1;
        var game = new Game([p1, p2], roundno, gamenum)

        if (round.bye !== null && (round.bye.id === p1.id || round.bye.id === p2.id)) {
            console.log("removing bye")
            this.setState(update(this.state, {
                week: {
                    rounds: {
                        [roundno-1]: {
                            bye: {
                                $set: null
                            },
                            games: {
                                $push: [game]
                            }
            }}}}), () => {this.reconcileAndBackup()})
            console.log(this.state.week.rounds[roundno-1].bye)
        } else {
            this.setState(update(this.state, {
                week: {
                    rounds: {
                        [roundno-1]: {
                            games: {
                                $push: [game]
                            }
            }}}}), () => {this.reconcileAndBackup()})
        }
    }

    generateRound() {
        if (this.state.week.finalized) {
            return;
        }

        var round;
        if (this.state.week.nextround === 1) {
            round = this.state.week.generateInitialRound()
        } else {
            round = this.state.week.generateNextRound()
        }
        
        this.setState(update(this.state, {
            week: {
                rounds: {$push: [round]}
        }}), () => {this.reconcileAndBackup()})
    }

    requestCancelCurrentRound() {
        if (this.state.week.canCancelCurrentRound()) {
            this.setState({
                showCancelRoundConfirmation: true,
                cancelRoundConfirmationText: ""
            });
        }
    }

    closeCancelRoundConfirmation() {
        this.setState({
            showCancelRoundConfirmation: false,
            cancelRoundConfirmationText: ""
        });
    }

    onCancelRoundConfirmationChange(event: React.ChangeEvent<HTMLInputElement>) {
        this.setState({cancelRoundConfirmationText: event.target.value});
    }

    confirmCancelCurrentRound() {
        if (this.state.cancelRoundConfirmationText.trim().toLowerCase() !== "confirm" ||
            !this.state.week.canCancelCurrentRound()) {
            return;
        }

        const cancelledRound = this.state.week.cancelCurrentRound();
        if (cancelledRound === null) {
            return;
        }

        this.setState({
            week: this.state.week,
            showCancelRoundConfirmation: false,
            cancelRoundConfirmationText: ""
        }, () => this.reconcileAndBackup());
    }

    playerChanged(pl: Player) {
        if (this.state.week.players.isIDAssigned(pl.id)) {
            const plstate = this.state.week.players.getPlayerFromID(pl.id).playingState
            pl.playingState = plstate;
            var indx = this.state.week.players.getIndexFromID(pl.id)
            this.setState(update(this.state, {
                week: {
                    players: {
                        players: {
                            [indx]: {$set: pl}
                        }
                    }
            }}), () => {this.savePlayers()})
        } else {
            this.setState(update(this.state, {
                week: {
                    players: {
                        players: {
                            $push: [pl]
                        }
                    }
            }}), () => {this.savePlayers()})
        }
    }

    savePlayers() {
        window.filesys.savePlayerFile(this.state.week.players.getJSON())
        this.reconcileAndBackup()
    }

    backup() {
        const jsondata = this.state.week.toJSONBackup();
        window.filesys.saveBackup(jsondata, "backup.json");

        const currenttime = new Date();
        const minssince = Math.abs((currenttime.getTime() - this.sinceBackup.getTime()) / 60000)

        console.log("mins", minssince)
        if (minssince > 0) {
            window.filesys.saveBackup(jsondata, currenttime.toISOString().substring(0, 16).replaceAll(':', '') + "-backup.json");
            this.sinceBackup = currenttime;
        }

    }

    onWeekEnd() {
        if (!this.state.week.finalized) {
            this.setState({showFinishConfirmation: true});
        }
    }

    cancelFinishWeek() {
        this.setState({showFinishConfirmation: false});
    }

    getGamesMissingScores() {
        return this.state.week.rounds.flatMap(round =>
            round.games
                .filter(game => !game.isFinished())
                .map(game => ({
                    roundNumber: round.number,
                    gameNumber: game.gameno,
                    playerNames: game.players.map(player => player.name)
                }))
        );
    }

    confirmFinishWeek() {
        if (this.state.week.finalized || this.finishingWeek) {
            return;
        }

        this.finishingWeek = true;
        try {
            this.state.week.calculateRankings(true);
            this.state.week.finalized = true;
            this.setState({week: this.state.week, showFinishConfirmation: false}, () => {
                this.backup();
                this.props.navigate("/scoreboard");
                this.finishingWeek = false;
            });
        } catch (error) {
            this.finishingWeek = false;
            throw error;
        }
    }

    downloadCSV() {
        if (this.state.week.finalized) {
            window.filesys.saveCSVFile(this.state.week.getCSVRankings());
        }
    }

    downloadPlayByPlay() {
        if (this.state.week.finalized && this.state.week.scoringLog !== null) {
            window.filesys.saveScoringLog(this.state.week.scoringLog);
        }
    }

    
    render() {
        const missingGames = this.state.showFinishConfirmation ? this.getGamesMissingScores() : [];
        const currentRound = this.state.week.rounds[this.state.week.rounds.length - 1];
        const pendingPlayer = this.state.pendingPlayerRemovalId === null
            ? null
            : this.state.week.players.getPlayerFromID(this.state.pendingPlayerRemovalId);
        const pendingPlayerGames = pendingPlayer && currentRound
            ? currentRound.games.filter(game =>
                game.players.some(player => player.id === pendingPlayer.id) && !game.isFinished()
            )
            : [];
        const occupiedTableIds = new Set(
            this.state.week.rounds
                .flatMap(round => round.games)
                .flatMap(game =>
                    game.isPlaying && !game.isFinished() && game.assignedTableId
                        ? [game.assignedTableId]
                        : []
                )
        );
        const tableNumberById = this.state.settings.poolTablesEnabled
            ? new Map<string, number>(this.state.settings.poolTables.map(table => [table.id, table.number] as const))
            : undefined;
        const progressAnimationDelay = this.state.settings.syncGameAnimations
            ? this.progressAnimationDelay
            : undefined;
        const progressAnimationSyncKey = this.state.settings.syncGameAnimations
            ? this.progressAnimationSyncKey
            : undefined;
        const scoredGames = currentRound?.games.filter(game =>
            game.scores.some(score => score !== null)
        ) ?? [];
        const menuCallbacks = {
            generateRound: this.generateRound,
            cancelRound: this.requestCancelCurrentRound,
            weekEnd: this.onWeekEnd,
            backupLoad: this.restoreFromBackup
        };
        const showLayoutView = this.state.settings.poolTablesEnabled &&
            new URLSearchParams(this.props.locationSearch).get("view") === "layout";

        return (
            <div className={`main theme-${this.state.settings.colorTheme}`}>
                {this.state.showFinishConfirmation && (
                    <div className="finish-week-backdrop">
                        <section
                            className="finish-week-dialog"
                            role="dialog"
                            aria-modal="true"
                            aria-labelledby="finish-week-title"
                        >
                            <h2 id="finish-week-title">Finish this week?</h2>
                            {missingGames.length > 0 ? (
                                <div className="finish-week-warning" role="alert">
                                    <strong>{missingGames.length} game(s) need a score or have a tie:</strong>
                                    <ul>
                                        {missingGames.map(game => (
                                            <li key={`${game.roundNumber}-${game.gameNumber}`}>
                                                Round {game.roundNumber}, Game {game.gameNumber}: {game.playerNames.join(" vs ")}
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            ) : (
                                <p>All games have valid scores.</p>
                            )}
                            <p className="finish-week-lock-notice">
                                Finishing will take you to the live table. Afterward you cannot start a new round,
                                enter or change scores, or add games. These actions will remain disabled for this week.
                            </p>
                            <div className="finish-week-dialog-actions">
                                <button type="button" onClick={this.cancelFinishWeek}>Cancel</button>
                                <button type="button" className="finish-week-confirm" onClick={this.confirmFinishWeek}>
                                    Finish Week
                                </button>
                            </div>
                        </section>
                    </div>
                )}
                {this.state.showCancelRoundConfirmation && currentRound && (
                    <div className="finish-week-backdrop">
                        <section
                            className="finish-week-dialog cancel-round-dialog"
                            role="dialog"
                            aria-modal="true"
                            aria-labelledby="cancel-round-title"
                        >
                            <h2 id="cancel-round-title">Cancel Round {currentRound.number}?</h2>
                            <div className="cancel-round-warning" role="alert">
                                <strong>This will permanently remove this round and discard all scores entered in it.</strong>
                                {scoredGames.length > 0 ? (
                                    <ul>
                                        {scoredGames.map(game => (
                                            <li key={game.gameno}>
                                                Game {game.gameno} ({game.players[0].name} vs {game.players[1].name}):
                                                {" "}{game.scores[0] ?? "no score"}–{game.scores[1] ?? "no score"}
                                            </li>
                                        ))}
                                    </ul>
                                ) : (
                                    <p>No scores have been entered in this round.</p>
                                )}
                                {currentRound.bye && (
                                    <p>{currentRound.bye.name}'s bye assignment will also be removed.</p>
                                )}
                            </div>
                            <p>
                                Only the most recently generated round can be cancelled. The previous rounds will remain unchanged.
                                To proceed, type <strong>confirm</strong> below.
                            </p>
                            <label htmlFor="cancel-round-confirmation">Type confirm to cancel this round</label>
                            <input
                                id="cancel-round-confirmation"
                                type="text"
                                value={this.state.cancelRoundConfirmationText}
                                onChange={this.onCancelRoundConfirmationChange}
                                autoComplete="off"
                            />
                            <div className="finish-week-dialog-actions">
                                <button type="button" onClick={this.closeCancelRoundConfirmation}>Keep Round</button>
                                <button
                                    type="button"
                                    className="cancel-round-confirm"
                                    disabled={this.state.cancelRoundConfirmationText.trim().toLowerCase() !== "confirm"}
                                    onClick={this.confirmCancelCurrentRound}
                                >
                                    Cancel Round
                                </button>
                            </div>
                        </section>
                    </div>
                )}
                {this.state.showPlayerRemovalConfirmation && pendingPlayer && (
                    <div className="finish-week-backdrop">
                        <section
                            className="finish-week-dialog cancel-round-dialog"
                            role="dialog"
                            aria-modal="true"
                            aria-labelledby="remove-player-match-title"
                        >
                            <h2 id="remove-player-match-title">Remove {pendingPlayer.name} from Active?</h2>
                            <div className="cancel-round-warning" role="alert">
                                <strong>This will stop and remove their unfinished match.</strong>
                                {pendingPlayerGames.map(game => {
                                    const opponent = game.players.find(player => player.id !== pendingPlayer.id);
                                    return (
                                        <p key={`${game.round}-${game.gameno}`}>
                                            Game {game.gameno}{opponent ? ` vs ${opponent.name}` : ""}:
                                            {" "}{game.scores[0] ?? "no score"}–{game.scores[1] ?? "no score"}
                                        </p>
                                    );
                                })}
                                <p>
                                    Any entered scores will be discarded and the assigned table released.
                                    Their opponent will be paired with the current bye if available, or receive the bye.
                                </p>
                            </div>
                            <div className="finish-week-dialog-actions">
                                <button type="button" onClick={this.cancelPlayerRemoval}>
                                    Keep {pendingPlayer.name} Active
                                </button>
                                <button
                                    type="button"
                                    className="cancel-round-confirm"
                                    onClick={this.confirmPlayerRemoval}
                                >
                                    Stop Match and Remove
                                </button>
                            </div>
                        </section>
                    </div>
                )}
                <Routes>
                    <Route path="/" element={
                        <div className="wrapper">
                            <MenuBar
                                currentScreen="matches"
                                weekFinished={this.state.week.finalized}
                                canCancelRound={this.state.week.canCancelCurrentRound()}
                                menuLogo={this.state.settings.menuLogo}
                                warningMessage={this.state.tableAssignmentMessage}
                                warningRevision={this.state.tableAssignmentMessageRevision}
                                onDismissWarning={this.dismissTableAssignmentMessage}
                                callbacks={menuCallbacks}
                            />
                            {showLayoutView ? (
                                <PoolTablesScreen
                                    settings={this.state.settings}
                                    week={this.state.week}
                                    saveError={this.state.settingsSaveError}
                                    onSettingsChange={this.updateAppSettings}
                                    onEnsureTableQueues={this.ensureTableQueues}
                                    onShowMatches={() => this.props.navigate("/", {replace: true})}
                                    onStartMatch={this.startTableMatch}
                                    onSkipMatch={this.skipTableMatch}
                                    onCompleteMatch={this.completeTableMatch}
                                />
                            ) : (
                                <MainWeekView week={this.state.week} callbacks={{
                                    scoreChanged: this.changeScore,
                                    progressChanged: this.setGameInProgress,
                                    addGame: this.addGame
                                }}
                                tableNumbers={tableNumberById}
                                progressAnimationDelay={progressAnimationDelay}
                                progressAnimationSyncKey={progressAnimationSyncKey}
                                players={this.state.week.players}
                                readOnly={this.state.week.finalized}
                                columnScrollEnabled={this.state.settings.columnScrollEnabled}
                                onToggleLayoutView={this.state.settings.poolTablesEnabled
                                    ? () => this.props.navigate("/?view=layout", {replace: true})
                                    : undefined}
                                />
                            )}
                        </div>
                    }/>
                    <Route path="/scoreboard" element={
                        <div className="wrapper">
                            <MenuBar
                                currentScreen="scores"
                                weekFinished={this.state.week.finalized}
                                canCancelRound={this.state.week.canCancelCurrentRound()}
                                menuLogo={this.state.settings.menuLogo}
                                warningMessage={this.state.tableAssignmentMessage}
                                warningRevision={this.state.tableAssignmentMessageRevision}
                                onDismissWarning={this.dismissTableAssignmentMessage}
                                callbacks={menuCallbacks}
                            />
                            <LiveScoringScreen
                                week={this.state.week}
                                callbacks={{
                                    downloadCSV: this.downloadCSV,
                                    downloadPlayByPlay: this.downloadPlayByPlay
                                }}
                            />
                        </div>
                    }/>
                    <Route path="/settings" element={
                        <div className="wrapper">
                            <MenuBar
                                currentScreen="settings"
                                weekFinished={this.state.week.finalized}
                                canCancelRound={this.state.week.canCancelCurrentRound()}
                                menuLogo={this.state.settings.menuLogo}
                                warningMessage={this.state.tableAssignmentMessage}
                                warningRevision={this.state.tableAssignmentMessageRevision}
                                onDismissWarning={this.dismissTableAssignmentMessage}
                                callbacks={menuCallbacks}
                            />
                            <SettingsScreen
                                settings={this.state.settings}
                                occupiedTableIds={occupiedTableIds}
                                saveError={this.state.settingsSaveError}
                                onSettingsChange={this.updateAppSettings}
                            />
                        </div>
                    }/>
                    <Route path="/pool-tables" element={<Navigate to="/?view=layout" replace/>}/>
                    <Route path="/players" element={
                        <div className="wrapper">
                            <MenuBar
                                currentScreen="players"
                                weekFinished={this.state.week.finalized}
                                canCancelRound={this.state.week.canCancelCurrentRound()}
                                menuLogo={this.state.settings.menuLogo}
                                warningMessage={this.state.tableAssignmentMessage}
                                warningRevision={this.state.tableAssignmentMessageRevision}
                                onDismissWarning={this.dismissTableAssignmentMessage}
                                callbacks={menuCallbacks}
                            />
                            <PlayerSelect
                                players={this.state.week.players}
                                columnScrollEnabled={this.state.settings.columnScrollEnabled}
                                callbacks={{playerStateChanged: this.changePlayingState}}
                            />
                        </div>
                    }/>
                    <Route path="/editplayer" element={
                        <div className="wrapper">
                            <MenuBar
                                currentScreen="players"
                                weekFinished={this.state.week.finalized}
                                canCancelRound={this.state.week.canCancelCurrentRound()}
                                menuLogo={this.state.settings.menuLogo}
                                warningMessage={this.state.tableAssignmentMessage}
                                warningRevision={this.state.tableAssignmentMessageRevision}
                                onDismissWarning={this.dismissTableAssignmentMessage}
                                callbacks={menuCallbacks}
                            />
                            <EditPlayerBox callbacks={{setPlayer: this.playerChanged}}/>
                        </div>
                    }/>
                </Routes>
            </div>
        )
    }
}

type MainPageProps = {
    inweek: Week;
    settings: AppSettings;
}

function MainPage(props: MainPageProps) {
    const navigate = useNavigate();
    const location = useLocation();
    return <Main
        inweek={props.inweek}
        settings={props.settings}
        navigate={navigate}
        locationSearch={location.search}
    />;
}

export default MainPage;