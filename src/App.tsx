import React, { useMemo, useState, useEffect } from "react";

// App básica para cargar deudas de proveedores
// Funciones:
// - Filtro por fecha (desde/hasta)
// - Nº de factura
// - Cantidad (subtotal = monto * cantidad)
// - Pagado (checkbox / visto)
// - Total calculado sobre la vista filtrada
// - Persistencia en localStorage y Export/Import CSV
// - Tests ligeros con console.assert

const TIPOS = ["Repuestos", "Accesorios"] as const;
const DETALLES = ["Módulo", "Cargador", "Cables", "Varios"] as const;

type Tipo = typeof TIPOS[number];
type Detalle = typeof DETALLES[number];

type Item = {
  id: string;
  tipo: Tipo;
  monto: number; // precio unitario en ARS
  cantidad: number; // unidades
  detalle: Detalle;
  factura: string; // número de factura
  fechaISO: string; // fecha de carga
  pagado: boolean; // estado de pago
};

const currency = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  maximumFractionDigits: 2,
});

function uid() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

const STORAGE_KEY = "deudas_proveedores_items_v3"; // versión con campo pagado

// ===== Utilidades puras =====
function parseLocalNumber(input: string): number {
  return Number((input || "").replace(",", "."));
}

function splitRows(text: string): string[] {
  return text.split(/\r?\n/);
}

function buildCSV(items: Item[]): string {
  const header = [
    "Tipo",
    "Monto (ARS)",
    "Cantidad",
    "Detalle",
    "Factura",
    "Fecha",
    "Pagado",
  ].join(",");
  const lines = items
    .slice()
    .reverse()
    .map((it) =>
      [
        it.tipo,
        String(it.monto).replace(".", ","),
        it.cantidad,
        it.detalle,
        (it.factura || "").replace(/,/g, " "),
        new Date(it.fechaISO).toLocaleString("es-AR"),
        it.pagado ? "SI" : "NO",
      ].join(",")
    );
  return [header, ...lines].join("\n");
}

export default function DeudasProveedoresApp() {
  const [items, setItems] = useState<Item[]>([]);

  // Form state
  const [tipo, setTipo] = useState<Tipo>("Repuestos");
  const [detalle, setDetalle] = useState<Detalle>("Módulo");
  const [monto, setMonto] = useState<string>("");
  const [cantidad, setCantidad] = useState<string>("1");
  const [factura, setFactura] = useState<string>("");
  const [pagado, setPagado] = useState<boolean>(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [desde, setDesde] = useState<string>("");
  const [hasta, setHasta] = useState<string>("");

  // Cargar de localStorage
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Item[];
        if (Array.isArray(parsed)) setItems(parsed);
      }
    } catch (e) {
      console.error(e);
    }
  }, []);

  // Guardar en localStorage
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  }, [items]);

  const filteredItems = useMemo(() => {
    const dFrom = desde ? new Date(`${desde}T00:00:00`) : null;
    const dTo = hasta ? new Date(`${hasta}T23:59:59.999`) : null;
    return items.filter((it) => {
      const d = new Date(it.fechaISO);
      if (dFrom && d < dFrom) return false;
      if (dTo && d > dTo) return false;
      return true;
    });
  }, [items, desde, hasta]);

  const total = useMemo(
    () =>
      filteredItems.reduce(
        (acc, it) => acc + (Number(it.monto) || 0) * (Number(it.cantidad) || 0),
        0
      ),
    [filteredItems]
  );

  function resetForm() {
    setTipo("Repuestos");
    setDetalle("Módulo");
    setMonto("");
    setCantidad("1");
    setFactura("");
    setPagado(false);
    setEditId(null);
    setError(null);
  }

  function validate(): string | null {
    if (!monto.trim()) return "Ingresá un monto";
    const num = parseLocalNumber(monto);
    if (Number.isNaN(num)) return "El monto debe ser numérico";
    if (num < 0) return "El monto no puede ser negativo";

    const qty = Number(cantidad);
    if (!cantidad.trim()) return "Ingresá una cantidad";
    if (!Number.isFinite(qty) || !Number.isInteger(qty) || qty <= 0)
      return "La cantidad debe ser un entero mayor a 0";

    return null;
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const v = validate();
    if (v) {
      setError(v);
      return;
    }
    const num = parseLocalNumber(monto);
    const qty = Number(cantidad);
    if (editId) {
      setItems((prev) =>
        prev.map((it) =>
          it.id === editId
            ? { ...it, tipo, detalle, monto: num, cantidad: qty, factura, pagado }
            : it
        )
      );
    } else {
      const item: Item = {
        id: uid(),
        tipo,
        detalle,
        monto: num,
        cantidad: qty,
        factura: factura.trim(),
        fechaISO: new Date().toISOString(),
        pagado,
      };
      setItems((prev) => [item, ...prev]);
    }
    resetForm();
  }

  function onEdit(id: string) {
    const it = items.find((x) => x.id === id);
    if (!it) return;
    setTipo(it.tipo);
    setDetalle(it.detalle);
    setMonto(String(it.monto));
    setCantidad(String(it.cantidad));
    setFactura(it.factura || "");
    setPagado(it.pagado);
    setEditId(it.id);
  }

  function onDelete(id: string) {
    setItems((prev) => prev.filter((x) => x.id !== id));
    if (editId === id) resetForm();
  }

  function togglePagado(id: string) {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, pagado: !it.pagado } : it)));
  }

  function exportCSV() {
    const csv = buildCSV(filteredItems);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `deudas_proveedores_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function importCSV(ev: React.ChangeEvent<HTMLInputElement>) {
    const file = ev.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result || "");
        const rows = splitRows(text).filter(Boolean);
        const [, ...data] = rows;
        const parsed: Item[] = data.map((row) => {
          const cols = row.split(",");
          const tipoStr = cols[0] || "Repuestos";
          const montoStr = cols[1] || "0";
          const cantStr = cols[2] || "1";
          const detalleStr = cols[3] || "Varios";
          const facturaStr = cols[4] || "";
          const fechaStr = cols[5] || new Date().toISOString();
          const pagadoStr = (cols[6] || "NO").trim().toUpperCase();
          const tipoVal = TIPOS.includes(tipoStr as Tipo) ? (tipoStr as Tipo) : "Repuestos";
          const detalleVal = DETALLES.includes(detalleStr as Detalle) ? (detalleStr as Detalle) : "Varios";
          const montoNum = parseLocalNumber(montoStr) || 0;
          const qtyNum = Math.max(1, Math.floor(Number(cantStr) || 1));
          const d = new Date(fechaStr);
          const fechaISO = isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
          const pagadoVal = pagadoStr === "SI";
          return {
            id: uid(),
            tipo: tipoVal,
            monto: montoNum,
            cantidad: qtyNum,
            detalle: detalleVal,
            factura: facturaStr,
            fechaISO,
            pagado: pagadoVal,
          };
        });
        setItems((prev) => [...parsed, ...prev]);
        ev.target.value = "";
      } catch (err) {
        alert("No se pudo importar el CSV. Verifica el formato.");
      }
    };
    reader.readAsText(file, "utf-8");
  }

  // ===== Tests ligeros (se ejecutan una vez) =====
  useEffect(() => {
    try {
      const g: any = window as any;
      if (g.__deudas_tests_v3__) return;
      g.__deudas_tests_v3__ = true;

      // buildCSV debe tener header + n filas y usar \n
      const csvSample = buildCSV([
        {
          id: "1",
          tipo: "Repuestos",
          monto: 100.5,
          cantidad: 2,
          detalle: "Módulo",
          factura: "A-1",
          fechaISO: new Date("2024-01-01T00:00:00Z").toISOString(),
          pagado: true,
        },
        {
          id: "2",
          tipo: "Accesorios",
          monto: 10,
          cantidad: 1,
          detalle: "Cables",
          factura: "B-2",
          fechaISO: new Date("2024-01-02T00:00:00Z").toISOString(),
          pagado: false,
        },
      ]);
      console.assert(csvSample.split("\n").length === 3, "CSV debe tener 3 líneas (header + 2 filas)");
      console.assert(/SI|NO/.test(csvSample), "CSV debe incluir estado Pagado SI/NO");

      // splitRows maneja CRLF y LF
      const rows = splitRows("a,b\r\nc,d\n");
      console.assert(rows.length === 3, "splitRows debe separar CRLF y LF");

      // parseLocalNumber con coma
      console.assert(parseLocalNumber("123,45") === 123.45, "parseLocalNumber debe convertir '123,45' a 123.45");
    } catch (e) {
      console.warn("Tests fallaron:", e);
    }
  }, []);

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-6xl mx-auto">
        <header className="mb-6">
          <h1 className="text-2xl font-bold tracking-tight">Deudas de Proveedores</h1>
          <p className="text-gray-600">Cargá los datos, filtrá por fecha y obtené el total automáticamente.</p>
        </header>

        {/* Filtros */}
        <div className="bg-white rounded-2xl shadow p-4 mb-4 grid sm:grid-cols-4 gap-3 items-end">
          <div className="sm:col-span-1">
            <label className="block text-sm font-medium mb-1">Desde</label>
            <input
              type="date"
              className="w-full rounded-xl border-gray-300 focus:border-gray-900 focus:ring-gray-900"
              value={desde}
              onChange={(e) => setDesde(e.target.value)}
            />
          </div>
          <div className="sm:col-span-1">
            <label className="block text-sm font-medium mb-1">Hasta</label>
            <input
              type="date"
              className="w-full rounded-xl border-gray-300 focus:border-gray-900 focus:ring-gray-900"
              value={hasta}
              onChange={(e) => setHasta(e.target.value)}
            />
          </div>
          <div className="sm:col-span-1 flex gap-2">
            <button
              type="button"
              onClick={() => {
                setDesde("");
                setHasta("");
              }}
              className="flex-1 rounded-2xl border px-4 py-2 font-medium hover:bg-gray-50"
            >
              Limpiar
            </button>
          </div>
          <div className="sm:col-span-1 text-right">
            <div className="text-sm text-gray-500">Total filtrado</div>
            <div className="text-2xl font-extrabold">{currency.format(total)}</div>
          </div>
        </div>

        <div className="grid md:grid-cols-3 gap-4 mb-6">
          <div className="md:col-span-2 bg-white rounded-2xl shadow p-4">
            <form onSubmit={onSubmit} className="grid lg:grid-cols-7 sm:grid-cols-3 gap-3 items-end">
              <div>
                <label className="block text-sm font-medium mb-1">Tipo</label>
                <select
                  className="w-full rounded-xl border-gray-300 focus:border-gray-900 focus:ring-gray-900"
                  value={tipo}
                  onChange={(e) => setTipo(e.target.value as Tipo)}
                >
                  {TIPOS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">Monto unit. (ARS)</label>
                <input
                  inputMode="decimal"
                  placeholder="0,00"
                  className="w-full rounded-xl border-gray-300 focus:border-gray-900 focus:ring-gray-900"
                  value={monto}
                  onChange={(e) => setMonto(e.target.value)}
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">Cantidad</label>
                <input
                  inputMode="numeric"
                  placeholder="1"
                  className="w-full rounded-xl border-gray-300 focus:border-gray-900 focus:ring-gray-900"
                  value={cantidad}
                  onChange={(e) => setCantidad(e.target.value)}
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">Detalle</label>
                <select
                  className="w-full rounded-xl border-gray-300 focus:border-gray-900 focus:ring-gray-900"
                  value={detalle}
                  onChange={(e) => setDetalle(e.target.value as Detalle)}
                >
                  {DETALLES.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">Nº Factura</label>
                <input
                  placeholder="A-0001-00012345"
                  className="w-full rounded-xl border-gray-300 focus:border-gray-900 focus:ring-gray-900"
                  value={factura}
                  onChange={(e) => setFactura(e.target.value)}
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">Pagado</label>
                <input type="checkbox" checked={pagado} onChange={(e) => setPagado(e.target.checked)} />
              </div>

              <div className="flex gap-2">
                <button
                  type="submit"
                  className="flex-1 rounded-2xl bg-black text-white px-4 py-2 font-medium hover:bg-gray-800 transition"
                >
                  {editId ? "Guardar" : "Agregar"}
                </button>
                {editId && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="rounded-2xl border px-4 py-2 font-medium hover:bg-gray-50"
                  >
                    Cancelar
                  </button>
                )}
              </div>

              {error && (
                <div className="lg:col-span-7 sm:col-span-3 text-sm text-red-600">{error}</div>
              )}
            </form>
          </div>

          <div className="bg-white rounded-2xl shadow p-4 flex flex-col justify-between">
            <div>
              <div className="text-sm text-gray-500">Total filtrado</div>
              <div className="text-3xl font-extrabold">{currency.format(total)}</div>
            </div>
            <div className="mt-4 flex gap-2">
              <button onClick={exportCSV} className="flex-1 rounded-2xl border px-4 py-2 font-medium hover:bg-gray-50">
                Exportar CSV
              </button>
              <label className="flex-1 rounded-2xl border px-4 py-2 font-medium text-center hover:bg-gray-50 cursor-pointer">
                Importar CSV
                <input type="file" accept=".csv" onChange={importCSV} className="hidden" />
              </label>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow overflow-auto">
          <table className="min-w-full">
            <thead className="bg-gray-100">
              <tr>
                <th className="text-left text-xs font-semibold uppercase tracking-wider px-4 py-3">Tipo</th>
                <th className="text-right text-xs font-semibold uppercase tracking-wider px-4 py-3">Monto unit. (ARS)</th>
                <th className="text-right text-xs font-semibold uppercase tracking-wider px-4 py-3">Cantidad</th>
                <th className="text-right text-xs font-semibold uppercase tracking-wider px-4 py-3">Subtotal</th>
                <th className="text-left text-xs font-semibold uppercase tracking-wider px-4 py-3">Detalle</th>
                <th className="text-left text-xs font-semibold uppercase tracking-wider px-4 py-3">Nº Factura</th>
                <th className="text-left text-xs font-semibold uppercase tracking-wider px-4 py-3">Fecha</th>
                <th className="text-left text-xs font-semibold uppercase tracking-wider px-4 py-3">Pagado</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-gray-500">
                    Sin registros para el rango seleccionado
                  </td>
                </tr>
              )}
              {filteredItems.map((it) => (
                <tr key={it.id} className="border-t">
                  <td className="px-4 py-3">{it.tipo}</td>
                  <td className="px-4 py-3 text-right">{currency.format(it.monto)}</td>
                  <td className="px-4 py-3 text-right">{it.cantidad}</td>
                  <td className="px-4 py-3 text-right font-medium">{currency.format(it.monto * it.cantidad)}</td>
                  <td className="px-4 py-3">{it.detalle}</td>
                  <td className="px-4 py-3">{it.factura || "-"}</td>
                  <td className="px-4 py-3">{new Date(it.fechaISO).toLocaleString("es-AR")}</td>
                  <td className="px-4 py-3">
                    <label className="inline-flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={it.pagado}
                        onChange={() => togglePagado(it.id)}
                      />
                      <span className={it.pagado ? "text-green-700" : "text-yellow-700"}>
                        {it.pagado ? "Pagado" : "Pendiente"}
                      </span>
                    </label>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex gap-2 justify-end">
                      <button onClick={() => onEdit(it.id)} className="rounded-xl border px-3 py-1 text-sm hover:bg-gray-50">
                        Editar
                      </button>
                      <button onClick={() => onDelete(it.id)} className="rounded-xl border px-3 py-1 text-sm hover:bg-gray-50">
                        Eliminar
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <footer className="text-xs text-gray-400 mt-4">
          Sugerencia: ajustá el rango de fechas para ver subtotales por período. Los datos se guardan localmente en tu navegador.
        </footer>
      </div>
    </div>
  );
}
