import { useState } from "react";
import type { ComponentPropsWithoutRef } from "react";

type Screen = "create" | "get" | "process";

const API_BASE_URL = "https://w24fsgkq27.execute-api.us-east-1.amazonaws.com/Prod";

const ORDER_EVENTS = [
  "pendingBiometricalVerification",
  "noVerificationNeeded",
  "paymentFailed",
  "orderCancelled",
  "biometricalVerificationSuccessful",
  "verificationFailed",
  "orderCancelledByUser",
  "paymentSuccessful",
  "preparingShipment",
  "itemDispatched",
  "itemReceivedByCustomer",
  "deliveryIssue",
] as const;

const ORDER_STATES = [
  "Pending",
  "OnHold",
  "PendingPayment",
  "Confirmed",
  "Processing",
  "Shipped",
  "Delivered",
] as const;

type OrderEvent = (typeof ORDER_EVENTS)[number];

type CreateOrderResponse = {
  orderId: string;
  state: string;
};

type OrderResponse = {
  id: string;
  productIds: string[];
  amount: number;
  state: string;
};

type ProcessEventResponse = {
  id: string;
  state: string;
};

type OrderHistoryEntry = {
  eventType: string;
  previousState: string;
  newState: string;
  timestamp: string;
};

type FormSubmitEvent = Parameters<NonNullable<ComponentPropsWithoutRef<"form">["onSubmit"]>>[0];

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  headers.set("Content-Type", "application/json");

  let response: Response;

  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers,
    });
  } catch {
    throw new Error("Unable to reach the backend API.");
  }

  if (!response.ok) {
    throw new Error(await getErrorMessage(response));
  }

  return (await response.json()) as T;
}

async function getErrorMessage(response: Response): Promise<string> {
  const payload = (await response.json().catch(() => null)) as
    | { detail?: string }
    | null;

  if (payload?.detail) {
    return payload.detail;
  }

  return `Request failed with status ${response.status}`;
}

function parseProductIds(rawValue: string): string[] {
  return rawValue
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
}

function App() {
  const [screen, setScreen] = useState<Screen>("create");

  return (
    <div className="app-shell">
      <header className="hero">
        <p className="eyebrow">Bridge Backend Assessment</p>
        <h1>Order console</h1>
        <p className="subtitle">
          A minimal React + Vite frontend for creating orders, checking their state,
          and processing events against the FastAPI backend.
        </p>
      </header>

      <nav className="tabs" aria-label="Order actions">
        <button
          type="button"
          className={screen === "create" ? "tab active" : "tab"}
          onClick={() => setScreen("create")}
        >
          Create Order
        </button>
        <button
          type="button"
          className={screen === "get" ? "tab active" : "tab"}
          onClick={() => setScreen("get")}
        >
          Get Order
        </button>
        <button
          type="button"
          className={screen === "process" ? "tab active" : "tab"}
          onClick={() => setScreen("process")}
        >
          Process Event
        </button>
      </nav>

      <main className="panel-grid">
        {screen === "create" ? <CreateOrderScreen /> : null}
        {screen === "get" ? <GetOrderScreen /> : null}
        {screen === "process" ? <ProcessEventScreen /> : null}
      </main>
    </div>
  );
}

function CreateOrderScreen() {
  const [productIds, setProductIds] = useState("sku-001, sku-002");
  const [amount, setAmount] = useState("120.5");
  const [result, setResult] = useState<CreateOrderResponse | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event: FormSubmitEvent) => {
    event.preventDefault();
    setError("");
    setResult(null);

    const parsedProductIds = parseProductIds(productIds);
    const parsedAmount = Number(amount);

    if (parsedProductIds.length === 0) {
      setError("Enter at least one product id.");
      return;
    }

    if (!Number.isFinite(parsedAmount)) {
      setError("Enter a valid amount.");
      return;
    }

    setLoading(true);

    try {
      const response = await requestJson<CreateOrderResponse>("/orders", {
        method: "POST",
        body: JSON.stringify({
          productIds: parsedProductIds,
          amount: parsedAmount,
        }),
      });
      setResult(response);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Unexpected error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="card">
      <div className="card-heading">
        <h2>Create Order</h2>
        <p>Submit product ids and an amount to create a new order.</p>
      </div>

      <form className="form" onSubmit={handleSubmit}>
        <label>
          <span>Product IDs</span>
          <input
            type="text"
            value={productIds}
            onChange={(event) => setProductIds(event.target.value)}
            placeholder="sku-001, sku-002"
          />
        </label>

        <label>
          <span>Amount</span>
          <input
            type="number"
            step="0.01"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            placeholder="120.50"
          />
        </label>

        <button type="submit" disabled={loading}>
          {loading ? "Creating..." : "Create Order"}
        </button>
      </form>

      {error ? <p className="message error">{error}</p> : null}
      {result ? (
        <div className="result">
          <span className="result-label">Created</span>
          <strong>{result.orderId}</strong>
          <p>State: {result.state}</p>
        </div>
      ) : null}
    </section>
  );
}

function GetOrderScreen() {
  const [orderId, setOrderId] = useState("");
  const [order, setOrder] = useState<OrderResponse | null>(null);
  const [history, setHistory] = useState<OrderHistoryEntry[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  

  const handleSubmit = async (event: FormSubmitEvent) => {
    event.preventDefault();
    setError("");
    setOrder(null);
    setHistory([]);

    if (!orderId.trim()) {
      setError("Enter an order id.");
      return;
    }

    setLoading(true);

    try {
      const trimmedOrderId = orderId.trim();

      const [orderResponse, historyResponse] = await Promise.all([
        requestJson<OrderResponse>(`/orders/${trimmedOrderId}`),
        requestJson<OrderHistoryEntry[]>(
          `/orders/${trimmedOrderId}/history`,
        ),
      ]);

      setOrder(orderResponse);
      setHistory(historyResponse);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Unexpected error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="card">
      <div className="card-heading">
        <h2>Get Order</h2>
        <p>Look up an order and display its current state.</p>
      </div>

      <form className="form" onSubmit={handleSubmit}>
        <label>
          <span>Order ID</span>
          <input
            type="text"
            value={orderId}
            onChange={(event) => setOrderId(event.target.value)}
            placeholder="order_123"
          />
        </label>

        <button type="submit" disabled={loading}>
          {loading ? "Loading..." : "Get Order"}
        </button>
      </form>

      {error ? <p className="message error">{error}</p> : null}
      {order ? (
        <div className="result stack">
          <div>
            <span className="result-label">Current State</span>
            <strong>{order.state}</strong>
          </div>
          <div style={{ marginTop: "1rem" }}>
            <h3>State Machine</h3>

            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: "0.5rem",
                alignItems: "center",
              }}
            >
              {ORDER_STATES.map((state) => (
                <div
                  key={state}
                  style={{
                    padding: "0.5rem 0.75rem",
                    borderRadius: "8px",
                    border: "1px solid #ccc",
                    fontWeight: state === order.state ? "bold" : "normal",
                    backgroundColor:
                      state === order.state ? "#4f46e5" : "transparent",
                    color:
                      state === order.state ? "white" : "inherit",
                  }}
                >
                  {state}
                </div>
              ))}
            </div>
          </div>
          <p>ID: {order.id}</p>
          <p>Product IDs: {order.productIds.join(", ")}</p>
          <p>Amount: {order.amount}</p>
          {history.length > 0 && (
            <>
              <h3>Event History</h3>

              <table>
                <thead>
                  <tr>
                    <th>Event</th>
                    <th>Previous</th>
                    <th>New</th>
                    <th>Timestamp</th>
                  </tr>
                </thead>

                <tbody>
                  {history.map((entry, index) => (
                    <tr key={index}>
                      <td>{entry.eventType}</td>
                      <td>{entry.previousState}</td>
                      <td>{entry.newState}</td>
                      <td>
                        {new Date(entry.timestamp).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}          
        </div>
      ) : null}
    </section>
  );
}

function ProcessEventScreen() {
  const [orderId, setOrderId] = useState("");
  const [eventType, setEventType] = useState<OrderEvent>("noVerificationNeeded");
  const [result, setResult] = useState<ProcessEventResponse | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event: FormSubmitEvent) => {
    event.preventDefault();
    setError("");
    setResult(null);

    if (!orderId.trim()) {
      setError("Enter an order id.");
      return;
    }

    setLoading(true);

    try {
      const response = await requestJson<ProcessEventResponse>(
        `/orders/${orderId.trim()}/events`,
        {
          method: "POST",
          body: JSON.stringify({
            eventType,
            metadata: {},
          }),
        },
      );
      setResult(response);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Unexpected error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="card">
      <div className="card-heading">
        <h2>Process Event</h2>
        <p>Send a single event to advance the order state machine.</p>
      </div>

      <form className="form" onSubmit={handleSubmit}>
        <label>
          <span>Order ID</span>
          <input
            type="text"
            value={orderId}
            onChange={(event) => setOrderId(event.target.value)}
            placeholder="order_123"
          />
        </label>

        <label>
          <span>Event</span>
          <select
            value={eventType}
            onChange={(event) => setEventType(event.target.value as OrderEvent)}
          >
            {ORDER_EVENTS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>

        <button type="submit" disabled={loading}>
          {loading ? "Processing..." : "Process Event"}
        </button>
      </form>

      {error ? <p className="message error">{error}</p> : null}
      {result ? (
        <div className="result">
          <span className="result-label">Updated State</span>
          <strong>{result.state}</strong>
          <p>Order: {result.id}</p>
        </div>
      ) : null}
    </section>
  );
}

export default App;
