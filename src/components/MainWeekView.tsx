import React from 'react';
import {Week} from "../logic/Week"
import {Player} from "../logic/Player"
import RoundColumn from "./RoundColumn"
import PlayerList from "../logic/PlayerList"
import '../styles/MainWeekView.css';

type MainWeekViewProps = {
    week: Week
    readOnly: boolean
    columnScrollEnabled: boolean
    onToggleLayoutView?: () => void
    tableNumbers?: ReadonlyMap<string, number>
    progressAnimationDelay?: string
    progressAnimationSyncKey?: number
    callbacks: {
        scoreChanged: (roundNo: number, gameNo: number, upperScore?: number | null, lowerScore?: number | null) => void
        progressChanged: (roundNo: number, gameNo: number, isPlaying: boolean) => void
        addGame: (roundNo: number, player1: Player, player2: Player) => void
    }
    players: PlayerList;
}

type MainWeekViewState = {
    activeCard: [number, number] | null
    searchQuery: string
}

class MainWeekView extends React.Component<MainWeekViewProps, MainWeekViewState> {
    constructor(props: MainWeekViewProps) {
        super(props);
        this.state = {
            activeCard: null,
            searchQuery: ""
        }
        this.oncardclick = this.oncardclick.bind(this)
        this.onSearchChange = this.onSearchChange.bind(this)
    }

    componentDidUpdate(previousProps: MainWeekViewProps) {
        if (this.props.week.rounds.length < previousProps.week.rounds.length &&
            this.state.activeCard !== null) {
            this.setState({activeCard: null});
        }
    }

    //oncardclick(round: number, game: number)

    renderRound(i: number) {
        if (this.state.activeCard !== null && this.state.activeCard[0] === i) {
            return (
                <RoundColumn round={this.props.week.rounds[i]} 
                    active={this.state.activeCard[1]}
                    callbacks={{
                        scoreChanged: this.props.callbacks.scoreChanged, 
                        progressChanged: this.props.callbacks.progressChanged,
                        addGame: this.props.callbacks.addGame,
                        cardClick: this.oncardclick
                    }}
                    players={this.props.players}
                    searchQuery={this.state.searchQuery}
                    tableNumbers={this.props.tableNumbers}
                    progressAnimationDelay={this.props.progressAnimationDelay}
                    progressAnimationSyncKey={this.props.progressAnimationSyncKey}
                    readOnly={this.props.readOnly}
                    key={i}/>
            )
        } else {
            return (
                <RoundColumn round={this.props.week.rounds[i]} 
                callbacks={{
                    scoreChanged: this.props.callbacks.scoreChanged, 
                    progressChanged: this.props.callbacks.progressChanged,
                    addGame: this.props.callbacks.addGame,
                    cardClick: this.oncardclick
                }}
                players={this.props.players}
                searchQuery={this.state.searchQuery}
                tableNumbers={this.props.tableNumbers}
                progressAnimationDelay={this.props.progressAnimationDelay}
                progressAnimationSyncKey={this.props.progressAnimationSyncKey}
                readOnly={this.props.readOnly}
                key={i}/>
            )
        }
        
    }

    oncardclick(round: number, game: number) {
        if (this.state.activeCard != null) {
            if (this.state.activeCard[0] === round && this.state.activeCard[1] === game) {
                this.setState({activeCard: null})
            } else {
                this.setState({activeCard: [round, game]})
            }
        } else {
            this.setState({activeCard: [round, game]})
        }
    }

    onSearchChange(event: React.ChangeEvent<HTMLInputElement>) {
        this.setState({searchQuery: event.target.value});
    }

    render() {
        var rows = [];
        for (var i = 0; i < this.props.week.rounds.length; i++) {
            rows.push(this.renderRound(i));
        }
        return (       
            <div className={`mainweekview-page${this.props.columnScrollEnabled ? "" : " column-scroll-disabled"}`}>
                <div className="player-search main-player-search">
                    <label htmlFor="main-player-search-input">Search matches</label>
                    <input
                        id="main-player-search-input"
                        type="search"
                        value={this.state.searchQuery}
                        onChange={this.onSearchChange}
                        placeholder="Filter by player name"
                    />
                    {this.props.onToggleLayoutView && (
                        <button
                            type="button"
                            className="matches-layout-toggle-button"
                            onClick={this.props.onToggleLayoutView}
                        >
                            Show Layout View
                        </button>
                    )}
                </div>
                <div className={`mainweekview${this.props.columnScrollEnabled ? "" : " column-scroll-disabled"}`}>
                    {rows}
                </div>
            </div>
        )   
    }
}

export default MainWeekView;