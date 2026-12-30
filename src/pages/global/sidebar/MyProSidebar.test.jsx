import "@testing-library/jest-dom";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { AppContext } from "../../../context/AppContext";
import { MyProSidebarProvider } from "./sidebarContext";

beforeAll(() => {
    global.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
    };
});

const Location = () => {
    const location = useLocation();
    return <span data-testid="location">{location.pathname}</span>;
};

const renderSidebar = (userData = {}) => {
    render(
        <MemoryRouter>
            <AppContext.Provider value={{ userData }}>
                <MyProSidebarProvider><Location /></MyProSidebarProvider>
            </AppContext.Provider>
        </MemoryRouter>
    );
    fireEvent.click(screen.getByText("HR Admin"));
    return screen.getByRole("link", { name: "Variable Components" });
};

test("navigates through a sidebar link without reloading", () => {
    const link = renderSidebar();
    expect(link).toHaveAttribute("href", "/variable-components");
    fireEvent.click(link);
    expect(screen.getByTestId("location")).toHaveTextContent("/variable-components");
});

test("leaves modified clicks to the browser", () => {
    const link = renderSidebar();
    let defaultPrevented;
    link.parentElement.addEventListener("click", (event) => {
        defaultPrevented = event.defaultPrevented;
        event.preventDefault();
    }, { once: true });

    fireEvent.click(link, { ctrlKey: true });
    expect(defaultPrevented).toBe(false);
    expect(screen.getByTestId("location")).toHaveTextContent("/");
});

test("closes the collapsed submenu after navigating", () => {
    renderSidebar();
    fireEvent.click(screen.getByRole("button"));
    fireEvent.click(screen.getByText("HR Admin").closest("a"));

    fireEvent.click(screen.getByRole("link", { name: "Variable Components" }));
    expect(screen.getByTestId("location")).toHaveTextContent("/variable-components");
    expect(screen.queryByRole("link", { name: "Variable Components" })).not.toBeInTheDocument();
});

test("scrolls an overflowing designation on hover and resets it on leave", () => {
    renderSidebar({ user_role: "A long designation" });
    const text = screen.getByRole("heading", { name: "A long designation" });
    const container = text.parentElement;
    const cancel = jest.fn();
    text.animate = jest.fn(() => ({ cancel }));
    Object.defineProperty(text, "scrollWidth", { value: 250 });
    Object.defineProperty(container, "clientWidth", { value: 100 });

    fireEvent.mouseEnter(container);
    expect(text.animate).toHaveBeenCalledWith(
        [{ transform: "translateX(0)" }, { transform: "translateX(-150px)" }],
        expect.objectContaining({ direction: "alternate", iterations: Infinity })
    );
    fireEvent.mouseLeave(container);
    expect(cancel).toHaveBeenCalledTimes(1);
});

test("does not scroll a designation that fits", () => {
    renderSidebar({ user_role: "Manager" });
    const text = screen.getByRole("heading", { name: "Manager" });
    text.animate = jest.fn();
    Object.defineProperty(text, "scrollWidth", { value: 80 });
    Object.defineProperty(text.parentElement, "clientWidth", { value: 100 });

    fireEvent.mouseEnter(text.parentElement);
    expect(text.animate).not.toHaveBeenCalled();
});
