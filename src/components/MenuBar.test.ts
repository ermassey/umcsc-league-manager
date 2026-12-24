import {afterEach, describe, expect, it, vi} from "vitest";
import MenuBar from "./MenuBar";

function createMenuBar(onDismissWarning: () => void) {
    return new MenuBar({
        currentScreen: "matches",
        weekFinished: false,
        canCancelRound: false,
        menuLogo: "default",
        warningMessage: "All active pool tables are in use.",
        warningRevision: 1,
        onDismissWarning,
        callbacks: {
            generateRound: () => {},
            cancelRound: () => {},
            weekEnd: () => {},
            backupLoad: () => {}
        }
    });
}

describe("menu warning notice", () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    it("automatically dismisses after five seconds", () => {
        vi.useFakeTimers();
        const dismissWarning = vi.fn();
        const menuBar = createMenuBar(dismissWarning);
        menuBar.componentDidMount();

        vi.advanceTimersByTime(4999);
        expect(dismissWarning).not.toHaveBeenCalled();
        vi.advanceTimersByTime(1);
        expect(dismissWarning).toHaveBeenCalledOnce();

        menuBar.componentWillUnmount();
    });

    it("dismisses immediately when requested", () => {
        vi.useFakeTimers();
        const dismissWarning = vi.fn();
        const menuBar = createMenuBar(dismissWarning);
        menuBar.componentDidMount();

        menuBar.dismissWarning();

        expect(dismissWarning).toHaveBeenCalledOnce();
        expect(vi.getTimerCount()).toBe(0);
        menuBar.componentWillUnmount();
    });
});
