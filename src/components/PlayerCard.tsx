import React from 'react';
import {Player, MembershipType, PlayingState} from "../logic/Player"

import {Draggable} from "@hello-pangea/dnd"

import "../styles/PlayerCard.css"



type PlayerCardProps = {
    player: Player;
    index: number;
    onEdit: (playerId: number) => void;
    moveTargets: {state: PlayingState; label: string; arrow: string}[];
    onMove: (state: PlayingState) => void;
}

type PlayerCardState = {
    nameOverflow: number
}

class PlayerCard extends React.Component<PlayerCardProps, PlayerCardState> {
    nameContainer: HTMLDivElement | null = null;
    nameText: HTMLSpanElement | null = null;
    nameResizeObserver: ResizeObserver | null = null;

    constructor(props: PlayerCardProps) {
        super(props)
        this.state = {nameOverflow: 0};
        this.onMouseDown = this.onMouseDown.bind(this);
        this.updateNameOverflow = this.updateNameOverflow.bind(this);
    }

    componentDidMount() {
        this.nameResizeObserver = new ResizeObserver(this.updateNameOverflow);
        if (this.nameContainer) {
            this.nameResizeObserver.observe(this.nameContainer);
        }
        if (this.nameText) {
            this.nameResizeObserver.observe(this.nameText);
        }
        this.updateNameOverflow();
    }

    componentDidUpdate() {
        this.updateNameOverflow();
    }

    componentWillUnmount() {
        this.nameResizeObserver?.disconnect();
    }

    updateNameOverflow() {
        if (!this.nameContainer || !this.nameText) {
            return;
        }

        const nameOverflow = Math.max(0, this.nameText.scrollWidth - this.nameContainer.clientWidth);
        if (nameOverflow !== this.state.nameOverflow) {
            this.setState({nameOverflow});
        }
    }

    getTags() {
        var tags = [];
        switch (this.props.player.member) {
            case (MembershipType.NONE):
                if (this.props.player.paid) {
                    tags.push(<div className="tag paid-tag">£</div>)
                } else {
                    tags.push(<div className="tag not-paid-tag">£</div>)
                }
            break;
            case (MembershipType.MEMBER):
                tags.push(<div className="tag member-tag">M</div>)
            break;
            case (MembershipType.ALUMNI):
                tags.push(<div className="tag alumni-tag">A</div>)
            break;
        }
        if (this.props.player.ap3) {
            tags.push(<div className="tag ap3-tag">AP3</div>)
        }
        return tags;
    }

    renderMoveButton(target: PlayerCardProps["moveTargets"][number]) {
        return (
            <button
                key={target.state}
                type="button"
                className="pl-move-button"
                aria-label={`Move ${this.props.player.name} to ${target.label}`}
                title={`Move to ${target.label}`}
                onMouseDown={event => event.stopPropagation()}
                onClick={event => {
                    event.stopPropagation();
                    this.props.onMove(target.state);
                }}
            >
                {target.arrow}
            </button>
        );
    }

    onMouseDown(event: React.MouseEvent) {
        if (event.button === 2) {
            this.props.onEdit(this.props.player.id);
        }
        if (event.detail === 3) {
            event.stopPropagation();
        }
    }

    render() {
        

        return (
            <Draggable
                key={this.props.player.id}
                draggableId={this.props.player.id.toString()}
                index={this.props.index}
            >
                {(provided) => (
                    <div className="pl-card" onMouseDown={this.onMouseDown} ref={provided.innerRef} {...provided.draggableProps} {...provided.dragHandleProps}>
                        <div className="pl-name-window" ref={element => {this.nameContainer = element}}>
                            <span
                                className={this.state.nameOverflow > 0 ? "pl-name-text is-overflowing" : "pl-name-text"}
                                ref={element => {this.nameText = element}}
                                style={{
                                    "--scroll-distance": `-${this.state.nameOverflow}px`,
                                    "--scroll-duration": `${Math.max(3, this.state.nameOverflow * 0.04)}s`
                                } as React.CSSProperties}
                            >
                                {this.props.player.name}
                            </span>
                        </div>
                        <div className="pl-middle-controls">
                            <div className="pl-move-controls">
                                {this.props.moveTargets
                                    .filter(target => target.arrow === "←")
                                    .map(target => this.renderMoveButton(target))}
                            </div>
                            <div className="pl-tags">{this.getTags()}</div>
                            <div className="pl-move-controls">
                                {this.props.moveTargets
                                    .filter(target => target.arrow === "→")
                                    .map(target => this.renderMoveButton(target))}
                            </div>
                        </div>
                        <div className="pl-elo">
                            {Math.round((this.props.player.startingelo + Number.EPSILON) * 10000) / 10000}
                        </div>
                    </div>
                )}
            </Draggable>
            
        )
    }
}

export default PlayerCard;