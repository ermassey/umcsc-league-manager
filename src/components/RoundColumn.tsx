import React from 'react';
import '../styles/RoundColumn.css';

import Game from "../logic/Game";
import {Player, PlayingState} from "../logic/Player";
import PlayerList from "../logic/PlayerList"
import {Round} from "../logic/Week";

import GameBox from "./GameBox";
import ByeBox from  "./ByeBox";

import update from "immutability-helper"

type RoundColumnProps = {
    round: Round;
    active?: number
    players: PlayerList
    searchQuery: string
    readOnly: boolean
    tableNumbers?: ReadonlyMap<string, number>
    progressAnimationDelay?: string
    progressAnimationSyncKey?: number
    callbacks: {
        cardClick: (roundNo: number, gameNo: number) => void;
        scoreChanged: (roundNo: number, gameNo: number, upperScore?: number | null, lowerScore?: number | null) => void;
        progressChanged: (roundNo: number, gameNo: number, isPlaying: boolean) => void;
        addGame: (roundNo: number, player1: Player, player2: Player) => void;
    }
}

class RoundColumn extends React.Component<RoundColumnProps> {
    games: Game[];

    constructor (props: RoundColumnProps) {
         super(props);
         this.games = this.props.round.getGames();
    }

    renderGame(i: number) {
        const game = this.games[i];
        const tableNumber = game.assignedTableId
            ? this.props.tableNumbers?.get(game.assignedTableId)
            : undefined;
        const gameKey = this.props.progressAnimationSyncKey === undefined
            ? i
            : `${this.props.progressAnimationSyncKey}-${i}`;
        if (this.props.active !== undefined && this.props.active === i) {
            return (
                <GameBox game={game} active={true} tableNumber={tableNumber}
                progressAnimationDelay={this.props.progressAnimationDelay}
                readOnly={this.props.readOnly} callbacks={this.props.callbacks} key={gameKey}/>
            )
        } else {
            return (
                <GameBox game={game} active={false} tableNumber={tableNumber}
                progressAnimationDelay={this.props.progressAnimationDelay}
                readOnly={this.props.readOnly} callbacks={this.props.callbacks} key={gameKey}/>
            )
        }
    }

    renderBye() {
        if (this.props.round.bye !== null) {
            return <ByeBox player={this.props.round.bye}/>
        }
    }

    render() {
        this.games = this.props.round.getGames();
        var rows = [];
        const query = this.props.searchQuery.trim().toLowerCase();
        if (this.props.round.bye != null &&
            (!query || this.props.round.bye.name.toLowerCase().includes(query))) {
            rows.push(this.renderBye());
        }
        for (var i = 0; i < this.games.length; i++) {
            const game = this.games[i];
            if (!query || game.players.some(player => player.name.toLowerCase().includes(query))) {
                rows.push(this.renderGame(i));
            }
        } 
        return (       
            <div className="roundcolumn">
                <div className="roundcolumn-title">Round {this.props.round.number}</div>
                {rows}
                <GameAddBox callbacks={{addGame: this.props.callbacks.addGame}} roundno={this.props.round.number}
                 players={this.props.players} round={this.props.round} readOnly={this.props.readOnly}></GameAddBox>
            </div>
        )   
    }
}

export default RoundColumn;

export function getPlayersWithoutGameInRound(players: Player[], round: Round): Player[] {
    const playersWithGames = new Set(round.getGames().flatMap(game => game.players.map(player => player.id)));
    return players.filter(player => !playersWithGames.has(player.id));
}

type GameAddBoxProps = {
    callbacks: {
        addGame: (roundNo: number, player1: Player, player2: Player) => void;
    }
    roundno: number;
    players: PlayerList;
    round: Round;
    readOnly: boolean;
}

type GameAddBoxState = {
    active: boolean
    player1: Player | null,
    player2: Player | null
}


class GameAddBox extends React.Component<GameAddBoxProps, GameAddBoxState> {

    constructor (props: GameAddBoxProps) {
        super(props);
        this.state = {
            active: false,
            player1: null,
            player2: null
        }
        this.onShowGameAdd = this.onShowGameAdd.bind(this);
        this.onNewGame = this.onNewGame.bind(this);
    }

    onShowGameAdd() {
        if (this.props.readOnly) {
            return;
        }
        if (this.state.active) {
            this.setState({active: false});
        } else {
            this.setState({active: true});
        }
    }

    handlePlayerChange(plid: number, playno: number) {
        console.log(plid);

        var pl = this.props.players.getPlayerFromID(plid)
        if (pl === null) {
            console.log("Error: tried to create a game with non existing player " + plid.toString())
        }
        if (playno === 1) {
            this.setState(update(this.state,
                {player1: {$set: pl}}
            ))
        } else {
            this.setState(update(this.state,
                {player2: {$set: pl}}
            ))
        }

    }

    buildPlayerForm() {
        let items = [];
        const availablePlayers = getPlayersWithoutGameInRound(this.props.players.getPlayers(), this.props.round);
        var i = 0;
        items.push(<optgroup label="Active" key="active"/>)
        for (const pl of availablePlayers.filter(player => player.playingState === PlayingState.PLAYING)) {
            items.push(<option key={i} value={pl.id}>{pl.name}</option>);   
            i++;
        }
        items.push(<optgroup label="Away" key="away"/>)
        for (const pl of availablePlayers.filter(player => player.playingState === PlayingState.AWAY)) {
            items.push(<option key={i} value={pl.id}>{pl.name}</option>);   
            i++;
        }
        items.push(<optgroup label="Inactive" key="inactive"/>)
        for (const pl of availablePlayers.filter(player => player.playingState === PlayingState.NOTPLAYING)) {
            items.push(<option key={i} value={pl.id}>{pl.name}</option>);   
            i++;
        }
        return items;
    }

    onNewGame() {
        if (this.props.readOnly) {
            return;
        }
        if (this.state.player1 === null || this.state.player2 === null) {
            return
        }
        const availablePlayers = getPlayersWithoutGameInRound(this.props.players.getPlayers(), this.props.round);
        if (!availablePlayers.some(player => player.id === this.state.player1?.id) ||
            !availablePlayers.some(player => player.id === this.state.player2?.id)) {
            return;
        }
        //var pl1 = this.props.players.getPlayerFromName('hello');
        console.log(this.state.player1)
        this.props.callbacks.addGame(this.props.roundno, this.state.player1, this.state.player2);
        
        //this.props.callbacks.addGame(this.props.roundno);
        this.setState({active: false})
    }

    render() {
        const availablePlayerIds = new Set(
            getPlayersWithoutGameInRound(this.props.players.getPlayers(), this.props.round).map(player => player.id)
        );
        const disableAddGame =  this.state.player1 === null || this.state.player2 === null || 
                                this.state.player1.id === this.state.player2.id ||
                                !availablePlayerIds.has(this.state.player1.id) ||
                                !availablePlayerIds.has(this.state.player2.id);
        return (       
            <div className="game-add-box">
                <div className="game-add-box-top">
                    <button className="game-add-show-btn" disabled={this.props.readOnly} onClick={this.onShowGameAdd}>
                        Add Game
                    </button>
                </div>
                {this.state.active && !this.props.readOnly &&
                    <form className="add-player-form">
                        <div className="add-player-form-left">
                            <select name="player1" className="add-player-select" id="add-player-1" onChange={(e) => this.handlePlayerChange(Number(e.target.value), 1)}>
                                {this.buildPlayerForm()}
                            </select>
                            <select name="player2" className="add-player-select" id="add-player-2" onChange={(e) => this.handlePlayerChange(Number(e.target.value), 2)}>
                                {this.buildPlayerForm()}
                            </select>
                        </div>
                        <div className="add-player-form-right">
                            <button type="button" className="add-game-btn" disabled={disableAddGame} onClick={this.onNewGame}>+</button>
                        </div>
                    </form>
                }
            </div>
        )   
    }
}

