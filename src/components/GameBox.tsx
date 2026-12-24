import React from 'react';
import Game from "../logic/Game"
import {FaPlay, FaStop} from "react-icons/fa";
import "../styles/GameBox.css"

export const GAME_PROGRESS_ANIMATION_DURATION_MS = 1500;

const AUTOFILL = true;

type GameBoxStyle = React.CSSProperties & {
    "--game-progress-animation-delay"?: string;
}

type GameBoxProps = {
    game: Game;
    active: boolean
    readOnly: boolean
    tableNumber?: number
    progressAnimationDelay?: string
    callbacks: {
        scoreChanged: (roundNo: number, gameNo: number, upperScore?: number | null, lowerScore?: number | null) => void;
        progressChanged: (roundNo: number, gameNo: number, isPlaying: boolean) => void;
        cardClick: (roundNo: number, gameNo: number) => void;
    }
}

class GameBox extends React.Component<GameBoxProps> {
    winner: number = 0;
    constructor (props: GameBoxProps) {
        super(props);
        
        this.setWinner();
        this.onClick = this.onClick.bind(this);
        this.onScoreChange = this.onScoreChange.bind(this);
        this.onProgressToggle = this.onProgressToggle.bind(this);
        
    }

    /**
     * Sets the winner depending on the scores, for display requirements
     */
    setWinner() {
        if (this.props.game.scores[0] == null || this.props.game.scores[1] == null) {
            this.winner = 0;
        } else if (this.props.game.scores[0] > this.props.game.scores[1]) {
            this.winner = -1;
        } else {
            this.winner = 1;
        }
    }

    /**
     * Toggles the score input boxes when the box is clicked.
     * 
     * Makes the callback to cardClick to clear any currently selected game box (including
     * this card if it is already selected)
     */
    onClick(event: React.MouseEvent<HTMLDivElement>) {
        if (this.props.readOnly) {
            return;
        }
        if ((event.target as HTMLBodyElement).className === "scoreinput") {
           event.stopPropagation(); // Prevent event if clicking on textbox
        } else {
            this.props.callbacks.cardClick(this.props.game.round-1, this.props.game.gameno-1)
        }
    }

    onProgressToggle(event: React.MouseEvent<HTMLButtonElement>) {
        event.stopPropagation();
        if (this.props.readOnly || this.props.game.isFinished()) {
            return;
        }
        this.props.callbacks.progressChanged(
            this.props.game.round - 1,
            this.props.game.gameno - 1,
            !this.props.game.isPlaying
        );
    }

    /**
     * Callback function changed input into score input boxes. 
     * 
     * Handles autofilling the other value and making the callback to change the state
     * with the new value.
     */
    onScoreChange(event: React.FormEvent<HTMLInputElement>) {
        if (this.props.readOnly) {
            return;
        }
        const newValue = event.currentTarget.value === "" ? null : parseInt(event.currentTarget.value);
        const otherValue = newValue === 0 ? 1 : 0;

        
        if (event.currentTarget.name === "upper") {
            if (AUTOFILL && this.props.game.scores.includes(null)) {
                this.props.callbacks.scoreChanged(this.props.game.round-1, this.props.game.gameno-1, 
                    newValue, otherValue)
                this.props.callbacks.cardClick(this.props.game.round-1, this.props.game.gameno-1);

            } else {
                this.props.callbacks.scoreChanged(this.props.game.round-1, this.props.game.gameno-1, 
                    newValue, undefined)
            }

        } else {
            if (AUTOFILL && this.props.game.scores.includes(null)) {
                this.props.callbacks.scoreChanged(this.props.game.round-1, this.props.game.gameno-1, 
                    otherValue, newValue)
                this.props.callbacks.cardClick(this.props.game.round-1, this.props.game.gameno-1);

            } else {
                this.props.callbacks.scoreChanged(this.props.game.round-1, this.props.game.gameno-1, 
                    undefined, newValue)
            }
        }
    }

    /**
     * Callback function for input into the score input boxes. Prevents non numeric characters 
     * from being input.
     */
    onScoreKeyPress(event: React.KeyboardEvent<HTMLInputElement>) { 
        const re = /[0-9]+/g;
        if (!re.test(event.key)) {
            event.preventDefault();
        }
    }

    /**
     * Renders the names, scores and input text boxes. 
     * 
     * Dynamically changes the classes depending on the state and winner to show/hide
     * the scores/inputs and the names in bold
     */
    renderPlayerRows() {
        var nameclass:[string, string] = ["name", "name"];
        var scoreclass:[string, string] = ["score hidden", "score hidden"];
        var inputclass:[string, string] = ["scoreinput hidden", "scoreinput hidden"];

        if (this.winner === -1) {
            nameclass = ["name winner", "name"]
            scoreclass = ["score winner", "score"]
        } else if (this.winner === 1) {
            nameclass = ["name", "name winner"]
            scoreclass = ["score", "score winner"]
        }

        if(this.props.active && !this.props.readOnly) {
            nameclass = ["name winner", "name winner"]
            scoreclass = ["score hidden", "score hidden"];
            inputclass = ["scoreinput", "scoreinput"];
        }

        return (
            <div className="game-card-players">
                <div className="gridbox-row">
                    <span className={nameclass[0]}>{this.props.game.players[0].name}</span>
                    <span className={scoreclass[0]}>{this.props.game.scores[0]}</span>
                    <input type="text" 
                    className={inputclass[0]}
                    aria-label={`${this.props.game.players[0].name} score`}
                    name="upper"
                    value={this.props.game.scores[0] === null ? "" : this.props.game.scores[0]}
                    disabled={this.props.readOnly}
                    onKeyPress={this.onScoreKeyPress}
                    onChange={this.onScoreChange}/>
                </div>
                <div className="gridbox-row">
                    <span className={nameclass[1]}>{this.props.game.players[1].name}</span>
                    <span className={scoreclass[1]}>{this.props.game.scores[1]}</span>
                    <input type="text" 
                    className={inputclass[1]}
                    aria-label={`${this.props.game.players[1].name} score`}
                    name="lower"
                    value={this.props.game.scores[1] === null ? "" : this.props.game.scores[1]}
                    disabled={this.props.readOnly}
                    onKeyPress={this.onScoreKeyPress}
                    onChange={this.onScoreChange}/>
                </div>
            </div>
        )
        
    }
    render () {
        this.setWinner();
        const isCompleted = this.props.game.isFinished();
        const statusClass = isCompleted
            ? " completed"
            : this.props.game.isPlaying
                ? " in-progress"
                : "";
        const progressAction = this.props.game.isPlaying
                ? "Stop marking this match as in progress"
                : "Mark this match as in progress";
        const ProgressIcon = this.props.game.isPlaying ? FaStop : FaPlay;
        const style: GameBoxStyle = {};
        if (this.props.progressAnimationDelay !== undefined) {
            style["--game-progress-animation-delay"] = this.props.progressAnimationDelay;
        }
        return (
            <div className={"gridbox game-card" + statusClass} style={style} onClick={this.onClick}>
                <div className="game-card-topline">
                    <span className="game-card-id">
                        Round {this.props.game.round} <span aria-hidden="true">·</span> Game {this.props.game.gameno}
                    </span>
                    <div className="game-card-header-actions">
                        {this.props.tableNumber !== undefined && (
                            <span className="game-table-number" title={`Assigned to table ${this.props.tableNumber}`}>
                                Table {this.props.tableNumber}
                            </span>
                        )}
                        {!isCompleted && (
                            <button
                                type="button"
                                className="game-progress-button"
                                aria-label={`Round ${this.props.game.round}, game ${this.props.game.gameno}: ${progressAction}`}
                                title={this.props.game.isPlaying ? "Stop match" : "Mark match in progress"}
                                aria-pressed={this.props.game.isPlaying}
                                disabled={this.props.readOnly}
                                onClick={this.onProgressToggle}
                            >
                                <ProgressIcon aria-hidden="true" focusable="false" />
                            </button>
                        )}
                    </div>
                </div>
                {this.renderPlayerRows()}
            </div>
        )
    }
}

export default GameBox