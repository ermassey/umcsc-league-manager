import React from 'react';
import PlayerList from "../logic/PlayerList";
import {MembershipType, PlayingState} from "../logic/Player"
import {Link, Navigate} from "react-router-dom"
import {DragDropContext, Droppable, DropResult} from "@hello-pangea/dnd"
import {
    FcAlphabeticalSortingAz,
    FcAlphabeticalSortingZa,
    FcGenericSortingAsc,
    FcGenericSortingDesc,
    FcNumericalSorting12,
    FcNumericalSorting21
} from "react-icons/fc"

import PlayerCard from "./PlayerCard"

import "../styles/PlayerSelect.css"



type PlayerSelectState = {
    order: PlayerOrders
    editPlayer: number | null
    searchQuery: string
    sortBy: PlayerSort | null
    sortDirections: Record<PlayerSort, "ascending" | "descending" | null>
}

type PlayerSort = "alphabetical" | "points" | "tags"

type PlayerOrders = {
    playing: number[]
    notplaying: number[]
    away: number[]
}

type PlayerSelectProps = {
    players: PlayerList
    columnScrollEnabled: boolean
    callbacks: {
        playerStateChanged: (playerId: number, state: PlayingState) => boolean | Promise<boolean>;
    }
}


class PlayerSelect extends React.Component<PlayerSelectProps, PlayerSelectState> {
    
    constructor(props: PlayerSelectProps) {
        super(props)
        this.state = {
            editPlayer: null,
            order: this.initOrder(),
            searchQuery: "",
            sortBy: null,
            sortDirections: {
                alphabetical: null,
                points: null,
                tags: null
            }
        }
        this.onDragEnd = this.onDragEnd.bind(this);
        this.editPlayerClick = this.editPlayerClick.bind(this);
        this.onSearchChange = this.onSearchChange.bind(this);
    }

    initOrder(): PlayerOrders {
        var order: PlayerOrders = {
            playing: [],
            notplaying: [],
            away: []
        }

        for (const pl of this.props.players.getPlayers()) {
            switch(pl.playingState) {
                case (PlayingState.PLAYING):
                    order.playing.push(pl.id);
                    break;
                case (PlayingState.NOTPLAYING):
                    order.notplaying.push(pl.id);
                    break;
                case (PlayingState.AWAY):
                    order.away.push(pl.id);
                    break;
            }
        }

        return order;
    }

    setNewOrder(plid: number, newIndx: number, dropID: string, clearSort = false) {
        const orderKey = dropID === "playing" ? "playing" : dropID === "not-playing" ? "notplaying" : "away";

        function addAfter<T>(array: T[], index: number, newItem: T): T[] {
            return [
                ...array.slice(0, index),
                newItem,
                ...array.slice(index)
            ];
        }

        const baseOrder = clearSort ? this.getSortedOrder(this.state.order) : this.state.order;
        var newOrder = baseOrder;
        newOrder = { // Removes the id from whichever list it started in
            playing: newOrder.playing.filter(p => p !== plid),
            notplaying: newOrder.notplaying.filter(p => p !== plid),
            away: newOrder.away.filter(p => p !== plid)
        }

        const destination = newOrder[orderKey];
        let insertionIndex = newIndx;
        const query = this.state.searchQuery.trim().toLowerCase();
        if (query) {
            const visiblePlayers = destination.filter(id =>
                this.props.players.getPlayerFromID(id).name.toLowerCase().includes(query)
            );
            if (newIndx < visiblePlayers.length) {
                insertionIndex = destination.indexOf(visiblePlayers[newIndx]);
            } else if (visiblePlayers.length > 0) {
                insertionIndex = destination.indexOf(visiblePlayers[visiblePlayers.length - 1]) + 1;
            } else {
                insertionIndex = destination.length;
            }
        }
        newOrder[orderKey] = addAfter(destination, insertionIndex, plid);

        this.setState({order: newOrder, sortBy: clearSort ? null : this.state.sortBy})

    }

    onDragEnd(result: DropResult) {
        const plid = parseInt(result.draggableId);
        if (!result.destination) {
            return
        }

        let nextState: PlayingState;
        if (result.destination.droppableId === "playing") {
            nextState = PlayingState.PLAYING;
        } else if (result.destination.droppableId === "not-playing") {
            nextState = PlayingState.NOTPLAYING;
        } else if (result.destination.droppableId === "away") {
            nextState = PlayingState.AWAY;
        } else {
            return;
        }
        const updateOrder = (applied: boolean) => {
            if (applied) {
                this.setNewOrder(plid, result.destination!.index, result.destination!.droppableId, true);
            }
        };
        const resultOfChange = this.props.callbacks.playerStateChanged(plid, nextState);
        if (typeof resultOfChange === "boolean") {
            updateOrder(resultOfChange);
        } else {
            resultOfChange.then(updateOrder);
        }
    }

    movePlayer(plid: number, state: PlayingState) {
        const dropID = state === PlayingState.PLAYING ? "playing" :
            state === PlayingState.NOTPLAYING ? "not-playing" : "away";
        const orderKey = state === PlayingState.PLAYING ? "playing" :
            state === PlayingState.NOTPLAYING ? "notplaying" : "away";

        const insertionIndex = this.state.order[orderKey].length;
        const updateOrder = (applied: boolean) => {
            if (applied) {
                this.setNewOrder(plid, insertionIndex, dropID);
            }
        };
        const resultOfChange = this.props.callbacks.playerStateChanged(plid, state);
        if (typeof resultOfChange === "boolean") {
            updateOrder(resultOfChange);
        } else {
            resultOfChange.then(updateOrder);
        }
    }

    editPlayerClick(playerId: number) {
        this.setState({editPlayer: playerId, order: this.state.order})
    }

    onSearchChange(event: React.ChangeEvent<HTMLInputElement>) {
        this.setState({searchQuery: event.target.value});
    }

    setSort(sortBy: PlayerSort) {
        this.setState(prevState => {
            const previousDirection = prevState.sortDirections[sortBy];
            const sortDirection = previousDirection === null || previousDirection === "descending"
                ? "ascending"
                : "descending";
            return {
                sortBy,
                sortDirections: {...prevState.sortDirections, [sortBy]: sortDirection}
            };
        });
    }

    getSortedPlayerIds(playerIds: number[]) {
        const sortBy = this.state.sortBy;
        if (!sortBy) {
            return playerIds;
        }

        const membershipOrder = [MembershipType.MEMBER, MembershipType.ALUMNI, MembershipType.NONE];
        const direction = this.state.sortDirections[sortBy] === "descending" ? -1 : 1;
        return [...playerIds].sort((playerIdA, playerIdB) => {
            const playerA = this.props.players.getPlayerFromID(playerIdA);
            const playerB = this.props.players.getPlayerFromID(playerIdB);
            let comparison = 0;

            switch (sortBy) {
                case "alphabetical":
                    comparison = playerA.name.localeCompare(playerB.name, undefined, {sensitivity: "base"});
                    break;
                case "points":
                    comparison = playerA.startingelo - playerB.startingelo;
                    break;
                case "tags":
                    comparison = membershipOrder.indexOf(playerA.member) - membershipOrder.indexOf(playerB.member);
                    if (comparison === 0) {
                        comparison = Number(playerA.paid) - Number(playerB.paid);
                    }
                    if (comparison === 0) {
                        comparison = Number(playerA.ap3) - Number(playerB.ap3);
                    }
                    break;
            }

            if (comparison === 0) {
                comparison = playerA.name.localeCompare(playerB.name, undefined, {sensitivity: "base"});
            }
            return (comparison || playerA.id - playerB.id) * direction;
        });
    }

    getSortedOrder(order: PlayerOrders): PlayerOrders {
        return {
            playing: this.getSortedPlayerIds(order.playing),
            notplaying: this.getSortedPlayerIds(order.notplaying),
            away: this.getSortedPlayerIds(order.away)
        };
    }

    renderPlayersWithState(state: PlayingState) {
        const order = state === PlayingState.PLAYING ? this.state.order.playing :
            state === PlayingState.NOTPLAYING ? this.state.order.notplaying : this.state.order.away;
        const query = this.state.searchQuery.trim().toLowerCase();
        const playerIds = this.getSortedPlayerIds(order.filter(plid =>
            this.props.players.getPlayerFromID(plid).name.toLowerCase().includes(query)
        ));
        const moveTargets = state === PlayingState.AWAY
            ? [{state: PlayingState.PLAYING, label: "Active", arrow: "→"}]
            : state === PlayingState.PLAYING
                ? [
                    {state: PlayingState.AWAY, label: "Away", arrow: "←"},
                    {state: PlayingState.NOTPLAYING, label: "Inactive", arrow: "→"}
                ]
                : [{state: PlayingState.PLAYING, label: "Active", arrow: "←"}];

        return playerIds.map((plid, index) => (
            <PlayerCard
                key={plid}
                onEdit={this.editPlayerClick}
                player={this.props.players.getPlayerFromID(plid)}
                index={index}
                moveTargets={moveTargets}
                onMove={this.movePlayer.bind(this, plid)}
            />
        ));
    }

    renderSortButton(sortBy: PlayerSort, label: string) {
        const isSelected = this.state.sortBy === sortBy;
        const direction = this.state.sortDirections[sortBy] ?? "ascending";
        const directionLabel = direction === "ascending" ? "ascending" : "descending";
        const SortIcon = sortBy === "alphabetical"
            ? direction === "ascending" ? FcAlphabeticalSortingAz : FcAlphabeticalSortingZa
            : sortBy === "points"
                ? direction === "ascending" ? FcNumericalSorting12 : FcNumericalSorting21
                : direction === "ascending" ? FcGenericSortingAsc : FcGenericSortingDesc;

        return (
            <button
                key={sortBy}
                type="button"
                className={`player-sort-button${isSelected ? " selected" : ""}`}
                aria-pressed={isSelected}
                aria-label={`Sort ${label.toLowerCase()} ${directionLabel}`}
                onClick={() => this.setSort(sortBy)}
            >
                <SortIcon className="player-sort-icon" aria-hidden="true" />
                <span>{label}</span>
            </button>
        );
    }

    render() {
        if (this.state.editPlayer) {
            const pl = this.props.players.getPlayerFromID(this.state.editPlayer);
            this.setState(prevState => ({editPlayer: null, order: prevState.order}));
            return <Navigate to="/editplayer" state={{player: pl}}></Navigate>
        }

        return (
            <main className={`player-select-screen${this.props.columnScrollEnabled ? "" : " column-scroll-disabled"}`}>
                <div className="row player-select-header">
                    <h1>Players</h1>
                    <Link id="back-btn" className="btn btn-pink" role="button" to="/">Matches</Link>
                    <Link id="new-pl-btn" className="btn btn-pink" role="button" to="/editplayer" state={{player: this.props.players.getNewPlayer()}}>New Player</Link>
                </div>
                <div className="player-search">
                    <label htmlFor="player-search-input">Search players</label>
                    <input
                        id="player-search-input"
                        type="search"
                        value={this.state.searchQuery}
                        onChange={this.onSearchChange}
                        placeholder="Filter by player name"
                    />
                </div>
                <div className="player-sort-controls" aria-label="Sort players">
                    {this.renderSortButton("alphabetical", "Alphabetical")}
                    {this.renderSortButton("points", "Points")}
                    {this.renderSortButton("tags", "Tags")}
                </div>
                <div className="column-titles">
                    <div className="col-title">Away</div>
                    <div className="col-title">Active</div>
                    <div className="col-title">Inactive</div>
                </div>
                <div className="column-holder">
                    <DragDropContext onDragEnd={this.onDragEnd}> 
                        <Droppable droppableId="away">
                            {(provided) => (
                                <div className="pl-col" {...provided.droppableProps} id="away-col" ref={provided.innerRef}>
                                    {this.renderPlayersWithState(PlayingState.AWAY)}
                                    {provided.placeholder}
                                </div>
                            )}
                        </Droppable>

                        <Droppable droppableId="playing">
                            {(provided) => (
                                <div className="pl-col" {...provided.droppableProps} id="playing-col" ref={provided.innerRef}>
                                    {this.renderPlayersWithState(PlayingState.PLAYING)}
                                    {provided.placeholder}
                                </div>
                            )}
                        </Droppable>
                        
                        <Droppable droppableId="not-playing">
                            {(provided) => (
                                <div className="pl-col" {...provided.droppableProps} id="not-playing-col" ref={provided.innerRef}>
                                    {this.renderPlayersWithState(PlayingState.NOTPLAYING)}
                                    {provided.placeholder}
                                </div>
                            )}
                        </Droppable>
                    </DragDropContext>
                </div>
            </main>
            
        )
    }
}

export default PlayerSelect;

