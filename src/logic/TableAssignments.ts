import {AppSettings, PoolTableSettings} from "./AppSettings";
import Game from "./Game";
import {Week} from "./Week";

function getGamesInOrder(week: Week): Game[] {
    return week.rounds
        .flatMap(round => round.games)
        .sort((gameA, gameB) =>
            gameA.round - gameB.round || gameA.gameno - gameB.gameno
        );
}

function getOccupiedTableIds(week: Week, exceptGame?: Game): Set<string> {
    const occupied = new Set<string>();
    for (const game of getGamesInOrder(week)) {
        if (game !== exceptGame && game.isPlaying && !game.isFinished() && game.assignedTableId) {
            occupied.add(game.assignedTableId);
        }
    }
    return occupied;
}

function getBusyPlayerIds(week: Week): Set<number> {
    const busy = new Set<number>();
    for (const game of getGamesInOrder(week)) {
        if (game.isPlaying && !game.isFinished()) {
            game.players.forEach(player => busy.add(player.id));
        }
    }
    return busy;
}

function isQueueEligible(game: Game, busyPlayerIds: Set<number>): boolean {
    return !game.isPlaying &&
        !game.isFinished() &&
        game.scores.every(score => score === null) &&
        game.players.every(player => !busyPlayerIds.has(player.id));
}

export function getAvailableTable(week: Week, settings: AppSettings, game: Game): PoolTableSettings | null {
    if (!settings.poolTablesEnabled) {
        return null;
    }

    const occupied = getOccupiedTableIds(week, game);
    const assignedTable = settings.poolTables.find(table =>
        table.id === game.assignedTableId && table.active && !occupied.has(table.id)
    );
    if (assignedTable) {
        return assignedTable;
    }

    return [...settings.poolTables]
        .filter(table => table.active && !occupied.has(table.id))
        .sort((tableA, tableB) => tableA.number - tableB.number)[0] ?? null;
}

export function reconcileTableAssignments(
    week: Week,
    settings: AppSettings,
    preferredTableIds: string[] = []
): Game[] {
    if (!settings.poolTablesEnabled) {
        return [];
    }

    const tablesById = new Map(settings.poolTables.map(table => [table.id, table]));
    const claimedTableIds = new Set<string>();
    const unassignedInProgress: Game[] = [];
    const queuedReservations: {game: Game; tableId: string}[] = [];
    const games = getGamesInOrder(week);
    const busyPlayerIds = getBusyPlayerIds(week);

    for (const game of games) {
        if (game.isFinished()) {
            game.isPlaying = false;
            game.assignedTableId = null;
        }
    }

    for (const game of games) {
        if (!game.isPlaying || game.isFinished()) {
            continue;
        }
        if (game.assignedTableId &&
            tablesById.has(game.assignedTableId) &&
            !claimedTableIds.has(game.assignedTableId)) {
            claimedTableIds.add(game.assignedTableId);
        } else {
            game.assignedTableId = null;
            unassignedInProgress.push(game);
        }
    }

    for (const game of games) {
        if (game.isPlaying || game.isFinished()) {
            continue;
        }
        const table = game.assignedTableId ? tablesById.get(game.assignedTableId) : undefined;
        if (table && table.active &&
            !claimedTableIds.has(table.id) &&
            isQueueEligible(game, busyPlayerIds)) {
            claimedTableIds.add(table.id);
            queuedReservations.push({game, tableId: table.id});
        } else {
            game.assignedTableId = null;
        }
    }

    const freeActiveTables = () => [...settings.poolTables]
        .filter(table => table.active && !claimedTableIds.has(table.id))
        .sort((tableA, tableB) => tableA.number - tableB.number);

    for (const game of unassignedInProgress) {
        let table = freeActiveTables().shift();
        if (!table) {
            const reservation = queuedReservations.pop();
            if (reservation) {
                reservation.game.assignedTableId = null;
                claimedTableIds.delete(reservation.tableId);
                table = tablesById.get(reservation.tableId);
            }
        }
        if (!table) {
            continue;
        }
        game.assignedTableId = table.id;
        claimedTableIds.add(table.id);
    }

    const preferredOrder = new Map(preferredTableIds.map((id, index) => [id, index]));
    const freeTables = freeActiveTables().sort((tableA, tableB) => {
        const orderA = preferredOrder.get(tableA.id) ?? Number.MAX_SAFE_INTEGER;
        const orderB = preferredOrder.get(tableB.id) ?? Number.MAX_SAFE_INTEGER;
        return orderA - orderB || tableA.number - tableB.number;
    });

    for (const table of freeTables) {
        const game = games.find(candidate =>
            candidate.assignedTableId === null &&
            isQueueEligible(candidate, busyPlayerIds) &&
            !(candidate.skippedTableIds ?? []).includes(table.id)
        );
        if (!game) {
            continue;
        }
        game.assignedTableId = table.id;
        claimedTableIds.add(table.id);
    }

    return unassignedInProgress.filter(game => game.assignedTableId === null);
}

function getNextSuitableGame(
    week: Week,
    currentGame: Game,
    tableId: string,
    respectSkippedGames: boolean
): Game | undefined {
    const games = getGamesInOrder(week);
    const currentIndex = games.indexOf(currentGame);
    const busyPlayerIds = getBusyPlayerIds(week);
    for (let offset = 1; offset < games.length; offset++) {
        const index = currentIndex < 0 ? offset - 1 : (currentIndex + offset) % games.length;
        const candidate = games[index];
        if (candidate !== currentGame &&
            isQueueEligible(candidate, busyPlayerIds) &&
            (!respectSkippedGames || !(candidate.skippedTableIds ?? []).includes(tableId))) {
            return candidate;
        }
    }
    return undefined;
}

export function hasNextSuitableMatch(week: Week, game: Game, tableId: string): boolean {
    return getNextSuitableGame(week, game, tableId, false) !== undefined;
}

export function skipQueuedMatch(
    week: Week,
    settings: AppSettings,
    game: Game,
    tableId: string
): Game[] | null {
    if (!settings.poolTablesEnabled ||
        game.assignedTableId !== tableId ||
        game.isPlaying ||
        game.isFinished()) {
        return null;
    }

    let nextGame = getNextSuitableGame(week, game, tableId, true);
    if (!nextGame) {
        if (!getNextSuitableGame(week, game, tableId, false)) {
            return null;
        }
        for (const candidate of getGamesInOrder(week)) {
            candidate.skippedTableIds = (candidate.skippedTableIds ?? [])
                .filter(skippedTableId => skippedTableId !== tableId);
        }
        game.skippedTableIds = [...new Set([...(game.skippedTableIds ?? []), tableId])];
        nextGame = getNextSuitableGame(week, game, tableId, true);
        if (!nextGame) {
            return null;
        }
    }

    const previousTableId = nextGame.assignedTableId;
    game.skippedTableIds = [...new Set([...(game.skippedTableIds ?? []), tableId])];
    nextGame.assignedTableId = tableId;
    game.assignedTableId = null;
    const preferredTableIds = [tableId];
    if (previousTableId && previousTableId !== tableId) {
        preferredTableIds.push(previousTableId);
    }
    return reconcileTableAssignments(week, settings, preferredTableIds);
}

export function resetSkippedMatches(week: Week): void {
    for (const game of getGamesInOrder(week)) {
        game.skippedTableIds = [];
    }
}
