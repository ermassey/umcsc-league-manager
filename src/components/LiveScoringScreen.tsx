import React from "react";
import {Week} from "../logic/Week";
import "../styles/LiveScoringScreen.css";

type LiveScoringScreenProps = {
    week: Week;
    callbacks: {
        downloadCSV: () => void;
        downloadPlayByPlay: () => void;
    }
}

function formatScore(value: number) {
    return (Math.round((value + Number.EPSILON) * 1000) / 1000).toFixed(3);
}

function LiveScoringScreen(props: LiveScoringScreenProps) {
    const players = props.week.getLiveRankings().filter(player => player.currentelo !== 0);
    let previousPoints: number | null = null;
    let rank = 0;

    return (
        <main className="live-scoring-screen">
            <header className="live-scoring-header">
                <h1>Live Scoring</h1>
                <p>{props.week.finalized ? "Final standings for this week." : "Preview standings based on the scores entered so far."}</p>
                <div className="live-scoring-actions">
                    <button type="button" disabled={!props.week.finalized} onClick={props.callbacks.downloadCSV}>
                        Download CSV
                    </button>
                    <button
                        type="button"
                        disabled={!props.week.finalized || props.week.scoringLog === null}
                        onClick={props.callbacks.downloadPlayByPlay}
                    >
                        Download Play-by-Play
                    </button>
                </div>
            </header>
            {players.length > 0 ? (
                <table className="live-scoring-table">
                    <thead>
                        <tr>
                            <th scope="col">Place</th>
                            <th scope="col">Player</th>
                            <th scope="col">Played</th>
                            <th scope="col">Wins</th>
                            <th scope="col">W/L</th>
                            <th scope="col">Points</th>
                            <th scope="col">+/-</th>
                        </tr>
                    </thead>
                    <tbody>
                        {players.map((player, index) => {
                            const points = Math.round((player.currentelo + Number.EPSILON) * 1000) / 1000;
                            if (points !== previousPoints) {
                                rank = index + 1;
                                previousPoints = points;
                            }

                            return (
                                <tr key={player.id}>
                                    <td>{rank}</td>
                                    <td>{player.name}</td>
                                    <td>{player.played}</td>
                                    <td>{player.wins}</td>
                                    <td>{player.played > 0 ? formatScore(player.wins / player.played) : "—"}</td>
                                    <td>{formatScore(player.currentelo)}</td>
                                    <td>{formatScore(player.elochange)}</td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            ) : (
                <p className="live-scoring-empty">No rankings are available yet.</p>
            )}
        </main>
    );
}

export default LiveScoringScreen;
