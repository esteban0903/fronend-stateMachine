import { useEffect, useMemo, useRef, useState } from "react";
import type { ComponentPropsWithoutRef } from "react";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "";

type Screen = "create" | "track";

type CreateOrderResponse = {
  orderId: string;
  state: string;
  shippingType: string;
};

type ProductResponse = {
  id: string;
  name: string;
  category: string;
};

type OrderResponse = {
  id: string;
  productIds: string[];
  products: ProductResponse[];
  amount: number;
  state: string;
  shippingType: string;
  origin?: string | null;
  destination?: string | null;
  workflowSteps: string[];
  allowedEvents: string[];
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

type ActionOption = {
  eventType: string;
  label: string;
  description: string;
  icon: string;
};

type ProductDraft = {
  name: string;
  category: string;
};

const PRODUCT_CATEGORY_OPTIONS = [
  { value: "NORMAL", label: "Normal" },
  { value: "PHARMACEUTICAL", label: "Pharmaceutical" },
  { value: "HAZARDOUS", label: "Hazardous" },
  { value: "FOOD", label: "Food" },
  { value: "CHEMICAL", label: "Chemical" },
];

const COUNTRY_OPTIONS = [
  { value: "COLOMBIA", label: "Colombia" },
  { value: "USA", label: "Estados Unidos" },
  { value: "MEXICO", label: "México" },
  { value: "SPAIN", label: "España" },
  { value: "BRAZIL", label: "Brasil" },
  { value: "ARGENTINA", label: "Argentina" },
  { value: "CANADA", label: "Canadá" },
];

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

function parseProducts(products: ProductDraft[]): Array<{ name: string; category: string }> {
  return products
    .map((product) => ({
      name: product.name.trim(),
      category: product.category || "NORMAL",
    }))
    .filter((product) => Boolean(product.name));
}

function formatStateLabel(value: string) {
  return value
    .replace(/_/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/\b\w/g, c => c.toUpperCase());
}

function formatEventLabel(value: string) {
  return value
    .replace(/_/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/\b\w/g, c => c.toUpperCase());
}

function formatCategoryLabel(category: string) {
  const option = PRODUCT_CATEGORY_OPTIONS.find(opt => opt.value === category);
  if (option) return option.label;

  return category
    .replace(/_/g, " ")
    .replace(/\b\w/g, c => c.toUpperCase());
}

function formatShippingType(value: string): string {
  if (!value) return "";
  const lower = value.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

function App() {
  const [screen, setScreen] = useState<Screen>("create");

  return (
    <div className="app-shell">
      <header className="hero">
        <p className="eyebrow">Bridge Backend Assessment</p>
        <h1>Order journey console</h1>
        <p className="subtitle">
          Follow each order like a live logistics workflow with guided milestones,
          visible transitions, and a presentation-ready timeline.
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
          className={screen === "track" ? "tab active" : "tab"}
          onClick={() => setScreen("track")}
        >
          Track Order
        </button>
      </nav>

      <main className="panel-grid">
        {screen === "create" ? <CreateOrderScreen onOpenTracking={() => setScreen("track")} /> : null}
        {screen === "track" ? <TrackOrderScreen /> : null}
      </main>
    </div>
  );
}

type CreateOrderScreenProps = {
  onOpenTracking: () => void;
};

function CreateOrderScreen({ onOpenTracking }: CreateOrderScreenProps) {
  const [products, setProducts] = useState<ProductDraft[]>([
    { name: "Laptop", category: "NORMAL" },
    { name: "Phone", category: "NORMAL" },
  ]);
  const [amount, setAmount] = useState("120.5");
  const [origin, setOrigin] = useState("COLOMBIA");
  const [destination, setDestination] = useState("USA");
  const [result, setResult] = useState<CreateOrderResponse | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleProductChange = (index: number, field: keyof ProductDraft, value: string) => {
    setProducts((currentProducts) =>
      currentProducts.map((product, currentIndex) =>
        currentIndex === index ? { ...product, [field]: value } : product,
      ),
    );
  };

  const addProduct = () => {
    setProducts((currentProducts) => [...currentProducts, { name: "", category: "NORMAL" }]);
  };

  const removeProduct = (index: number) => {
    setProducts((currentProducts) => currentProducts.filter((_, currentIndex) => currentIndex !== index));
  };

  const handleSubmit = async (event: FormSubmitEvent) => {
    event.preventDefault();
    setError("");
    setResult(null);

    const parsedProducts = parseProducts(products);
    const parsedAmount = Number(amount);

    if (parsedProducts.length === 0) {
      setError("Enter at least one product name.");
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
          products: parsedProducts,
          amount: parsedAmount,
          origin,
          destination,
          shippingType: origin === destination ? "LOCAL" : "INTERNATIONAL",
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
        <h2>Create order</h2>
        <p>Add the product names, choose the origin and destination, and the shipping workflow will be selected automatically.</p>
      </div>

      <form className="form" onSubmit={handleSubmit}>
        <div className="card-heading compact">
          <h3>Products</h3>
          <p>Write the product name and choose its type.</p>
        </div>

        {products.map((product, index) => (
          <div key={`${product.name}-${index}`} className="product-card">
            <div className="product-card-header">
              <h4>Product {index + 1}</h4>
              {products.length > 1 ? (
                <button type="button" className="secondary-button" onClick={() => removeProduct(index)}>
                  Remove
                </button>
              ) : null}
            </div>

            <div className="summary-grid">
              <label>
                <span>Product name</span>
                <input
                  type="text"
                  value={product.name}
                  onChange={(event) => handleProductChange(index, "name", event.target.value)}
                  placeholder="Product name"
                />
              </label>

              <div>
                <span>Type</span>
                <div className="category-options">
                  {PRODUCT_CATEGORY_OPTIONS.map((option) => (
                    <label key={option.value} className="category-option">
                      <input
                        type="radio"
                        name={`category-${index}`}
                        checked={product.category === option.value}
                        onChange={() => handleProductChange(index, "category", option.value)}
                      />
                      {option.label}
                    </label>
                  ))}
                </div>
              </div>
            </div>
          </div>
        ))}

        <button type="button" className="secondary-button" onClick={addProduct}>
          Add product
        </button>

        <div className="summary-grid">
          <label>
            <span>Origin country</span>
            <select value={origin} onChange={(event) => setOrigin(event.target.value)}>
              {COUNTRY_OPTIONS.map((country) => (
                <option key={country.value} value={country.value}>
                  {country.label}
                </option>
              ))}
            </select>
          </label>

          <label>
            <span>Destination country</span>
            <select value={destination} onChange={(event) => setDestination(event.target.value)}>
              {COUNTRY_OPTIONS.map((country) => (
                <option key={country.value} value={country.value}>
                  {country.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="shipping-summary">
          <strong>{origin === destination ? "Local shipment" : "International shipment"}</strong>
          <div>
            {origin === destination ? "Same country selected, so the order will use the local flow." : "Different countries selected, so the order will use the international flow."}
          </div>
        </div>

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
          {loading ? "Creating..." : "Create order"}
        </button>
      </form>

      {error ? <p className="message error">{error}</p> : null}
      {result ? (
        <div className="result summary-card" style={{ border: "1px solid #10b981", backgroundColor: "#f0fdf4" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span style={{ fontSize: "1.2rem" }}>🎉</span>
            <strong style={{ color: "#065f46", fontSize: "1.1rem" }}>Order created successfully</strong>
          </div>
          <div className="summary-grid" style={{ marginTop: "8px" }}>
            <div>
              <span className="result-label">Order ID</span>
              <strong>{result.orderId}</strong>
            </div>
            <div>
              <span className="result-label">Current State</span>
              <strong>{formatStateLabel(result.state)}</strong>
            </div>
            <div>
              <span className="result-label">Shipping Type</span>
              <strong>{formatShippingType(result.shippingType)}</strong>
            </div>
          </div>
          <button type="button" className="secondary-button" onClick={onOpenTracking} style={{ marginTop: "4px" }}>
            Open order journey
          </button>
        </div>
      ) : null}
    </section>
  );
}

function TrackOrderScreen() {
  const [orderId, setOrderId] = useState("");
  const [order, setOrder] = useState<OrderResponse | null>(null);
  const [history, setHistory] = useState<OrderHistoryEntry[]>([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [highlightedSteps, setHighlightedSteps] = useState<string[]>([]);
  const previousWorkflowRef = useRef<string[]>([]);

  const EVENT_METADATA: Record<string, { label: string; description: string; icon: string }> = {
    paymentSuccessful: { label: "Confirm payment", description: "Move the order to packed", icon: "💳" },
    cancelOrder: { label: "Cancel order", description: "Stop the order before shipment", icon: "🛑" },
    shipOrder: { label: "Ship order", description: "Move it to shipped", icon: "🚚" },
    deliverOrder: { label: "Deliver order", description: "Mark it as delivered", icon: "✅" },
    dispatched: { label: "Dispatch to airport", description: "Send to origin airport", icon: "✈️" },
    airportCheckCompleted: { label: "Airport check", description: "Confirm airport check completed", icon: "🛂" },
    customsApproved: { label: "Customs approved", description: "Customs clearance completed", icon: "🧾" },
    flightArrived: { label: "Flight arrived", description: "International flight has arrived", icon: "🛬" },
    airportInspectionCompleted: { label: "Airport inspection", description: "Destination airport inspection completed", icon: "🔎" },
    laboratoryApproved: {label: "Laboratory approved",description: "Laboratory inspection completed",icon: "🧪",},
    militaryApproved: {label: "Military approved",description: "Military inspection completed",icon: "🪖",},
    healthApproved: {label: "Health approved",description: "Health inspection completed",icon: "🩺",},
    };

  const actions = useMemo<ActionOption[]>(() => {
    if (!order) return [];
    const allowed = order.allowedEvents || [];
    return allowed.map((eventType) => {
      const meta = EVENT_METADATA[eventType];
      return {
        eventType,
        label: meta ? meta.label : formatEventLabel(eventType),
        description: meta ? meta.description : "Dynamic workflow event",
        icon: meta ? meta.icon : "⚙️",
      };
    });
  }, [order]);

  useEffect(() => {
    if (!order) {
      setHighlightedSteps([]);
      return;
    }

    const previousWorkflow = previousWorkflowRef.current;
    if (previousWorkflow.length > 0 && order.workflowSteps.join("|") !== previousWorkflow.join("|")) {
      const inserted = order.workflowSteps.filter((step) => !previousWorkflow.includes(step));
      setHighlightedSteps(inserted);
      if (inserted.length > 0) {
        setMessage(`Workflow updated by rules: ${inserted.join(" → ")}`);
      }
    } else {
      setHighlightedSteps([]);
    }

    previousWorkflowRef.current = order.workflowSteps;
  }, [order]);

  const workflowSteps = useMemo(() => {
    if (!order) {
      return [];
    }

    return order.workflowSteps.length > 0 ? order.workflowSteps : [order.state];
  }, [order]);

  const currentStateIndex = useMemo(() => {
    if (!order) {
      return -1;
    }

    return workflowSteps.findIndex((step) => step === order.state);
  }, [order, workflowSteps]);

  const loadOrder = async (lookupId: string, resetView = true) => {
    setError("");
    setMessage("");

    if (resetView) {
      setOrder(null);
      setHistory([]);
      setHighlightedSteps([]);
      previousWorkflowRef.current = [];
    }

    if (!lookupId.trim()) {
      setError("Enter an order id.");
      return;
    }

    setLoading(true);

    try {
      const trimmedId = lookupId.trim();
      const [orderResponse, historyResponse] = await Promise.all([
        requestJson<OrderResponse>(`/orders/${trimmedId}`),
        requestJson<OrderHistoryEntry[]>(`/orders/${trimmedId}/history`),
      ]);

      setOrder(orderResponse);
      setHistory(historyResponse);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Unexpected error");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (event: FormSubmitEvent) => {
    event.preventDefault();
    await loadOrder(orderId);
  };

  const handleAction = async (eventType: string) => {
    if (!order) {
      return;
    }

    setExecuting(true);
    setError("");
    setMessage("");

    try {
      await requestJson<ProcessEventResponse>(`/orders/${order.id}/events`, {
        method: "POST",
        body: JSON.stringify({
          eventType,
          metadata: {},
        }),
      });

      await loadOrder(order.id, false);
      setMessage(`✓ Event executed: ${eventType}`);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Unexpected error");
    } finally {
      setExecuting(false);
    }
  };

  return (
    <section className="card">
      <div className="card-heading">
        <h2>Order tracking</h2>
        <p>Inspect the journey, move the order forward with one click, and watch the workflow adapt.</p>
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
          {loading ? "Loading..." : "Load order"}
        </button>
      </form>

      {error ? <p className="message error">{error}</p> : null}
      {message ? <p className="message success">{message}</p> : null}

      {order ? (
        <div className="order-dashboard">
          <div className="overview-card">
            <div className="status-pill">Live shipment</div>
            <h3>{order.id}</h3>
            <div className="summary-grid">
              <div>
                <span className="result-label">Current state</span>
                <strong>{formatStateLabel(order.state)}</strong>
              </div>
              <div>
                <span className="result-label">Shipping type</span>
                <strong>{formatShippingType(order.shippingType)}</strong>
              </div>
              <div>
                <span className="result-label">Amount</span>
                <strong>{order.amount}</strong>
              </div>
            </div>

            <div style={{ marginTop: "20px", borderTop: "1px solid rgba(16, 32, 51, 0.08)", paddingTop: "16px" }}>
              <h4 style={{ margin: "0 0 12px 0", fontSize: "0.9rem", color: "#516074", textTransform: "uppercase", letterSpacing: "0.08em", fontWeight: 700 }}>Products</h4>
              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                {order.products && order.products.length > 0 ? (
                  order.products.map((product) => (
                    <div key={product.id} style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                      <div style={{ display: "flex", alignItems: "baseline", gap: "6px", fontWeight: 600, color: "#102033" }}>
                        <span style={{ color: "#5b6475" }}>•</span>
                        <span>{product.name}</span>
                      </div>
                      <div style={{ fontSize: "0.85rem", color: "#516074", paddingLeft: "12px" }}>
                        {formatCategoryLabel(product.category)}
                      </div>
                    </div>
                  ))
                ) : (
                  <div style={{ fontSize: "0.85rem", color: "#5b6475" }}>No products</div>
                )}
              </div>
            </div>
          </div>

          <div className="timeline-card">
            <div className="card-heading compact">
              <h3>Workflow timeline</h3>
              <p>The order moves through this path and highlights the current stage.</p>
            </div>

            {workflowSteps.length > 0 ? (
              <div className="timeline" role="list" aria-label="Order workflow">
                {workflowSteps.map((step, index) => {
                  const isCurrent = step === order.state;
                  const status = isCurrent
                    ? "active"
                    : currentStateIndex >= 0
                      ? index < currentStateIndex
                        ? "completed"
                        : "upcoming"
                      : index === 0
                        ? "active"
                        : "upcoming";
                  const isInserted = highlightedSteps.includes(step);

                  return (
                    <div key={`${step}-${index}`} className={`timeline-step ${status}${isInserted ? " inserted" : ""}`} role="listitem">
                      <div className="timeline-marker">
                        {status === "completed" ? "✓" : status === "active" ? "●" : "○"}
                      </div>
                      <div className="timeline-content">
                        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                          <strong>{formatStateLabel(step)}</strong>
                          {isInserted ? (
                            <span className="inserted-badge" style={{
                              fontSize: "0.7rem",
                              fontWeight: "700",
                              padding: "2px 6px",
                              backgroundColor: "#f59e0b",
                              color: "#ffffff",
                              borderRadius: "4px",
                              textTransform: "uppercase",
                              letterSpacing: "0.05em"
                            }}>Rule Engine</span>
                          ) : null}
                        </div>
                        {isCurrent ? <span>Current status</span> : null}
                        {isInserted ? (
                          <span style={{ fontSize: "0.75rem", color: "#b45309", fontWeight: "600", marginTop: "2px" }}>
                            Inserted dynamically
                          </span>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="muted">No workflow steps available yet.</p>
            )}
          </div>

          <div className="actions-card">
            <div className="card-heading compact">
              <h3>Next available actions</h3>
              <p>Select the next milestone that should happen for this order.</p>
            </div>

            {actions.length > 0 ? (
              <div className="action-list">
                {actions.map((action) => (
                  <button
                    key={action.eventType}
                    type="button"
                    className="action-button"
                    onClick={() => void handleAction(action.eventType)}
                    disabled={executing}
                  >
                    <span className="action-icon">{action.icon}</span>
                    <span className="action-body">
                      <strong>{action.label}</strong>
                      <span>{action.description}</span>
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="muted-card">No guided action is available for this state.</div>
            )}
          </div>

          <div className="history-card">
            <div className="card-heading compact">
              <h3>Event history</h3>
              <p>A scrollable record of what happened along the way.</p>
            </div>

            {history.length > 0 ? (
              <div className="history-list">
                {history.map((entry, index) => (
                  <div key={`${entry.eventType}-${index}`} className="history-item">
                    <div className="history-time">{new Date(entry.timestamp).toLocaleTimeString()}</div>
                    <div>
                      <strong>{formatEventLabel(entry.eventType)}</strong>
                      <p>
                        {formatStateLabel(entry.previousState)} → {formatStateLabel(entry.newState)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="muted">This order has not advanced yet.</p>
            )}
          </div>
        </div>
      ) : null}
    </section>
  );
}

export default App;