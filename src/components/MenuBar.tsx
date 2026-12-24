import React from 'react';
import logo from "../img/logo.png";
import wpcLogo from "../img/wpcLogo.png";
import type {MenuLogo} from "../logic/AppSettings";
import "../styles/MenuBar.css"
import {Link} from "react-router-dom"
import {FiCheck, FiGrid, FiPlus, FiRotateCcw, FiSettings, FiTrendingUp, FiUpload, FiUsers, FiX} from "react-icons/fi";

type MenuBarProps = {
    currentScreen: "matches" | "scores" | "settings" | "players"
    weekFinished: boolean
    canCancelRound: boolean
    menuLogo: MenuLogo
    warningMessage: string | null
    warningRevision: number
    onDismissWarning: () => void
    callbacks: {
        generateRound: () => void
        cancelRound: () => void
        weekEnd: () => void
        backupLoad: () => void
    }
}

class MenuBar extends React.Component<MenuBarProps> {
    warningTimer: ReturnType<typeof setTimeout> | null = null;

    constructor(props: MenuBarProps) {
        super(props);
        this.onGenerateClick = this.onGenerateClick.bind(this);
        this.onCancelRoundClick = this.onCancelRoundClick.bind(this);
        this.onWeekEndClick = this.onWeekEndClick.bind(this);
        this.onBackupLoadClick = this.onBackupLoadClick.bind(this);
        this.dismissWarning = this.dismissWarning.bind(this);
    }

    componentDidMount() {
        this.scheduleWarningDismissal();
    }

    componentDidUpdate(previousProps: MenuBarProps) {
        if (previousProps.warningMessage !== this.props.warningMessage ||
            previousProps.warningRevision !== this.props.warningRevision) {
            this.scheduleWarningDismissal();
        }
    }

    componentWillUnmount() {
        this.clearWarningTimer();
    }

    clearWarningTimer() {
        if (this.warningTimer !== null) {
            clearTimeout(this.warningTimer);
            this.warningTimer = null;
        }
    }

    scheduleWarningDismissal() {
        this.clearWarningTimer();
        if (this.props.warningMessage !== null) {
            this.warningTimer = setTimeout(() => {
                this.warningTimer = null;
                this.props.onDismissWarning();
            }, 5000);
        }
    }

    dismissWarning() {
        this.clearWarningTimer();
        this.props.onDismissWarning();
    }

    onGenerateClick(): void {
        this.props.callbacks.generateRound();
    }

    onCancelRoundClick(): void {
        this.props.callbacks.cancelRound();
    }

    onWeekEndClick(): void {
        this.props.callbacks.weekEnd();
    }

    onBackupLoadClick(): void {
        this.props.callbacks.backupLoad();
    }

    render() {
        return (
            <div className="menubar">
                <div className="menubar-primary">
                    <Link to="/" className="menubar-brand" aria-label="UMCSC League home">
                        <img id="logo" src={this.props.menuLogo === "wpc" ? wpcLogo : logo} alt=""/>
                        <span className="menubar-brand-copy">
                            <strong>UMCSC</strong>
                            <span>LEAGUE MANAGER</span>
                        </span>
                    </Link>
                    <nav className="menubar-navigation" aria-label="Main navigation">
                        <Link
                            id="matchesMenuButton"
                            className="menubar-link"
                            to="/"
                            aria-current={this.props.currentScreen === "matches" ? "page" : undefined}
                        >
                            <FiGrid aria-hidden="true"/> Matches
                        </Link>
                        <Link
                            id="playerMenuButton"
                            className="menubar-link"
                            to="/players"
                            aria-current={this.props.currentScreen === "players" ? "page" : undefined}
                        >
                            <FiUsers aria-hidden="true"/> Players
                        </Link>
                        <Link
                            id="liveTableMenuButton"
                            className="menubar-link"
                            to="/scoreboard"
                            aria-current={this.props.currentScreen === "scores" ? "page" : undefined}
                        >
                            <FiTrendingUp aria-hidden="true"/> Live Table
                        </Link>
                        <Link
                            id="settingsMenuButton"
                            className="menubar-link"
                            to="/settings"
                            aria-current={this.props.currentScreen === "settings" ? "page" : undefined}
                        >
                            <FiSettings aria-hidden="true"/> Settings
                        </Link>
                    </nav>
                    <div className="menubar-actions">
                        <button id="backupRestoreButton" className="menubar-action secondary" onClick={this.onBackupLoadClick}>
                            <FiUpload aria-hidden="true"/> Load Backup
                        </button>
                        <button
                            id="cancelRoundButton"
                            className="menubar-action secondary"
                            disabled={this.props.weekFinished || !this.props.canCancelRound}
                            title={this.props.weekFinished
                                ? "A finalized week cannot be changed"
                                : this.props.canCancelRound
                                    ? "Cancel the most recently generated round"
                                    : "No round available, or this backup lacks rollback data"}
                            onClick={this.onCancelRoundClick}
                        >
                            <FiRotateCcw aria-hidden="true"/> Cancel Round
                        </button>
                        <button
                            id="finishWeekButton"
                            className="menubar-action finish"
                            disabled={this.props.weekFinished}
                            onClick={this.onWeekEndClick}
                        >
                            <FiCheck aria-hidden="true"/> {this.props.weekFinished ? "Week Finished" : "Finish Week"}
                        </button>
                        <button
                            id="genRoundButton"
                            className="menubar-action generate"
                            disabled={this.props.weekFinished}
                            onClick={this.onGenerateClick}
                        >
                            <FiPlus aria-hidden="true"/> Generate Round
                        </button>
                    </div>
                </div>
                {this.props.warningMessage !== null && (
                    <div className="menubar-warning" role="alert">
                        <span>{this.props.warningMessage}</span>
                        <button
                            type="button"
                            className="menubar-warning-dismiss"
                            aria-label="Dismiss warning"
                            title="Dismiss warning"
                            onClick={this.dismissWarning}
                        >
                            <FiX aria-hidden="true"/>
                        </button>
                        <span className="menubar-warning-countdown" aria-hidden="true">
                            <span key={this.props.warningRevision}/>
                        </span>
                    </div>
                )}
            </div>
        )
    }
}

export default MenuBar;