// @ts-nocheck
import React, { useState, useEffect } from 'react';
import { BarChart3, LogOut, Plus, Trash2, Eye, EyeOff, Lock, User, DollarSign, TrendingUp, Clock, AlertCircle, Check } from 'lucide-react';

// Types
const DENOMINATIONS = [
  { value: 20000, label: '$20.000' },
  { value: 10000, label: '$10.000' },
  { value: 5000, label: '$5.000' },
  { value: 2000, label: '$2.000' },
  { value: 1000, label: '$1.000' },
  { value: 500, label: '$500' },
  { value: 200, label: '$200' },
  { value: 100, label: '$100' },
];

const PAYMENT_METHODS = {
  CASH: 'cash',
  BANK_TRANSFER: 'bank_transfer',
  DEBIT_CARD: 'debit_card',
};

// Compute change breakdown greedily (matches sales inventory logic)
function computeChangeBreakdown(amount, billsCopy) {
  const result = {};
  let remaining = amount;
  for (let i = 0; i < DENOMINATIONS.length && remaining > 0; i++) {
    const denom = DENOMINATIONS[i].value;
    const use = Math.min(Math.floor(remaining / denom), billsCopy[denom] || 0);
    if (use > 0) {
      result[denom] = use;
      remaining -= use * denom;
    }
  }
  return remaining === 0 ? result : null;
}

// Persistence helpers
const STORAGE_KEY = 'cash-register-session-v1';

function loadPersistedState() {
  try {
    if (typeof window === 'undefined') return null;
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    // Revive Date objects
    (data.transactions || []).forEach(t => {
      if (t.date) t.date = new Date(t.date);
      if (t.lastEditedAt) t.lastEditedAt = new Date(t.lastEditedAt);
    });
    (data.auditLog || []).forEach(l => {
      if (l.timestamp) l.timestamp = new Date(l.timestamp);
    });
    (data.closings || []).forEach(c => {
      if (c.date) c.date = new Date(c.date);
    });
    return data;
  } catch {
    return null;
  }
}

function persistState(state) {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

// Main Application
export default function CashRegisterApp() {
  const [currentScreen, setCurrentScreen] = useState('login');
  const [currentUser, setCurrentUser] = useState(null);
  const [registerOpen, setRegisterOpen] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  const persisted = typeof window !== 'undefined' ? loadPersistedState() : null;

  // Register State (rehydrated from localStorage so an open session survives logout/login)
  const [bills, setBills] = useState(persisted?.bills || {});
  const [transactions, setTransactions] = useState(persisted?.transactions || []);
  const [auditLog, setAuditLog] = useState(persisted?.auditLog || []);
  const [closings, setClosings] = useState(persisted?.closings || []);
  const [editingTransaction, setEditingTransaction] = useState(null);

  // Register open state also persisted
  const [registerOpenState, setRegisterOpenState] = useState(persisted?.registerOpen || false);
  const registerOpen = registerOpenState;
  const setRegisterOpen = setRegisterOpenState;

  // Persist whenever operational state changes
  useEffect(() => {
    persistState({
      bills,
      transactions,
      auditLog,
      closings,
      registerOpen: registerOpenState,
    });
  }, [bills, transactions, auditLog, closings, registerOpenState]);

  // Clear messages
  useEffect(() => {
    if (error) setTimeout(() => setError(null), 4000);
    if (success) setTimeout(() => setSuccess(null), 3000);
  }, [error, success]);

  // Handle logout — do NOT clear register data; the open session must survive re-login
  const handleLogout = () => {
    setCurrentUser(null);
    setCurrentScreen('login');
    setEditingTransaction(null);
  };

  // Reset all operational data after a successful cash closing
  const resetSession = () => {
    setBills({});
    setTransactions([]);
    setAuditLog([]);
    setRegisterOpen(false);
    setEditingTransaction(null);
  };

  // Navigation based on screen and state
  const renderScreen = () => {
    if (!currentUser) {
      return <LoginScreen onLogin={(user) => {
        setCurrentUser(user);
        setCurrentScreen('dashboard');
      }} setError={setError} />;
    }

    if (!registerOpen) {
      return <RegisterOpeningScreen 
        onOpen={(initialBills) => {
          setBills(initialBills);
          setRegisterOpen(true);
          setCurrentScreen('dashboard');
          setSuccess('Caja abierta exitosamente');
        }}
        setError={setError}
        closings={closings}
        onViewClosings={() => setCurrentScreen('closings-history')}
      />;
    }

    switch (currentScreen) {
      case 'dashboard':
        return <DashboardScreen 
          onNavigate={setCurrentScreen}
          bills={bills}
          transactions={transactions}
          currentUser={currentUser}
        />;
      case 'sales':
        return <SalesScreen
          onNavigate={(screen) => { setEditingTransaction(null); setCurrentScreen(screen); }}
          bills={bills}
          setBills={setBills}
          transactions={transactions}
          setTransactions={setTransactions}
          setAuditLog={setAuditLog}
          currentUser={currentUser}
          setError={setError}
          setSuccess={setSuccess}
          editingTransaction={editingTransaction}
          clearEditing={() => setEditingTransaction(null)}
        />;
      case 'history':
        return <HistoryScreen
          onNavigate={setCurrentScreen}
          transactions={transactions}
          currentUser={currentUser}
          isAdmin={currentUser?.role === 'admin'}
          setTransactions={setTransactions}
          setAuditLog={setAuditLog}
          auditLog={auditLog}
          setError={setError}
          setSuccess={setSuccess}
          startEdit={(t) => { setEditingTransaction(t); setCurrentScreen('sales'); }}
        />;
      case 'closing':
        return <ClosingScreen
          onNavigate={setCurrentScreen}
          bills={bills}
          transactions={transactions}
          setAuditLog={setAuditLog}
          currentUser={currentUser}
          setError={setError}
          setSuccess={setSuccess}
          closings={closings}
          setClosings={setClosings}
          resetSession={resetSession}
        />;
      case 'closings-history':
        return <ClosingsHistoryScreen
          onNavigate={setCurrentScreen}
          closings={closings}
        />;
      case 'audit':
        return <AuditLogScreen
          onNavigate={setCurrentScreen}
          auditLog={auditLog}
        />;
      default:
        return <DashboardScreen 
          onNavigate={setCurrentScreen}
          bills={bills}
          transactions={transactions}
          currentUser={currentUser}
        />;
    }
  };

  return (
    <div className="min-h-screen bg-gray-900 text-white font-sans">
      {/* Header */}
      {currentUser && (
        <header className="bg-gray-800 border-b border-gray-700 px-6 py-4 sticky top-0 z-50">
          <div className="flex justify-between items-center max-w-7xl mx-auto">
            <div>
              <h1 className="text-2xl font-bold text-white">Caja POS Argentina</h1>
              <p className="text-sm text-gray-400">{currentUser.name} • {currentUser.role === 'admin' ? 'Administrador' : 'Cajero'}</p>
            </div>
            <button
              onClick={handleLogout}
              className="flex items-center gap-2 bg-red-600 hover:bg-red-700 px-4 py-2 rounded-lg transition text-white font-semibold"
            >
              <LogOut size={20} /> Salir
            </button>
          </div>
        </header>
      )}

      {/* Messages */}
      {error && (
        <div className="fixed top-20 right-6 bg-red-500 text-white px-6 py-3 rounded-lg shadow-lg flex items-center gap-2 z-40 max-w-md">
          <AlertCircle size={20} />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="fixed top-20 right-6 bg-green-500 text-white px-6 py-3 rounded-lg shadow-lg flex items-center gap-2 z-40 max-w-md">
          <Check size={20} />
          <span>{success}</span>
        </div>
      )}

      {/* Main Content */}
      <main className="max-w-7xl mx-auto">
        {renderScreen()}
      </main>
    </div>
  );
}

// LOGIN SCREEN
function LoginScreen({ onLogin, setError }) {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [selectedRole, setSelectedRole] = useState('cashier');

  const handleLogin = (e) => {
    e.preventDefault();
    
    // Validation
    if (!password) {
      setError('Ingrese contraseña');
      return;
    }

    // Demo credentials
    const adminPassword = '1234';
    const cashierPassword = '5678';

    if (selectedRole === 'admin' && password === adminPassword) {
      onLogin({ name: 'Administrador', role: 'admin', id: 'admin_1' });
    } else if (selectedRole === 'cashier' && password === cashierPassword) {
      onLogin({ name: 'Cajero 1', role: 'cashier', id: 'cashier_1' });
    } else {
      setError('Contraseña incorrecta');
      setPassword('');
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 p-4">
      <div className="w-full max-w-md bg-gray-800 border border-gray-700 rounded-2xl p-8 shadow-2xl">
        <div className="text-center mb-8">
          <div className="bg-blue-600 w-16 h-16 rounded-full mx-auto mb-4 flex items-center justify-center">
            <DollarSign size={32} className="text-white" />
          </div>
          <h1 className="text-3xl font-bold text-white mb-2">Caja POS</h1>
          <p className="text-gray-400">Gestión de Caja para Retail Argentino</p>
        </div>

        <form onSubmit={handleLogin} className="space-y-6">
          {/* Role Selection */}
          <div>
            <label className="block text-sm font-semibold text-gray-300 mb-3">Tipo de Usuario</label>
            <div className="space-y-3">
              {[
                { value: 'cashier', label: 'Cajero', icon: <User size={20} /> },
                { value: 'admin', label: 'Administrador', icon: <Lock size={20} /> },
              ].map(role => (
                <label key={role.value} className="flex items-center p-3 border-2 rounded-lg cursor-pointer transition"
                  style={{
                    borderColor: selectedRole === role.value ? '#3b82f6' : '#374151',
                    backgroundColor: selectedRole === role.value ? '#1e3a8a' : '#111827'
                  }}>
                  <input
                    type="radio"
                    value={role.value}
                    checked={selectedRole === role.value}
                    onChange={(e) => setSelectedRole(e.target.value)}
                    className="mr-3"
                  />
                  <div className="flex items-center gap-2 text-gray-200 font-medium">
                    {role.icon}
                    {role.label}
                  </div>
                </label>
              ))}
            </div>
          </div>

          {/* Password */}
          <div>
            <label className="block text-sm font-semibold text-gray-300 mb-2">Contraseña</label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Ingrese contraseña"
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-4 py-3 text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 text-lg"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-200"
              >
                {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
              </button>
            </div>
            <p className="text-xs text-gray-500 mt-2">Demo: Cajero (5678) | Admin (1234)</p>
          </div>

          <button
            type="submit"
            className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-4 px-4 rounded-lg transition text-lg"
          >
            Ingresar
          </button>
        </form>
      </div>
    </div>
  );
}

// REGISTER OPENING SCREEN
function RegisterOpeningScreen({ onOpen, setError, closings, onViewClosings }) {
  const [billCounts, setBillCounts] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleChange = (denomination, value) => {
    setBillCounts({
      ...billCounts,
      [denomination]: value === '' ? 0 : Math.max(0, parseInt(value) || 0),
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setIsSubmitting(true);

    // Simulate validation
    setTimeout(() => {
      onOpen(billCounts);
      setIsSubmitting(false);
    }, 500);
  };

  const totalCash = DENOMINATIONS.reduce((sum, denom) => {
    return sum + (denom.value * (billCounts[denom.value] || 0));
  }, 0);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 p-4">
      <div className="w-full max-w-2xl bg-gray-800 border border-gray-700 rounded-2xl p-8 shadow-2xl">
        <h1 className="text-3xl font-bold text-white mb-2">Apertura de Caja</h1>
        <p className="text-gray-400 mb-8">Ingrese la cantidad de billetes disponibles</p>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {DENOMINATIONS.map(denom => (
              <div key={denom.value}>
                <label className="block text-sm font-semibold text-gray-300 mb-2">{denom.label}</label>
                <input
                  type="number"
                  min="0"
                  value={billCounts[denom.value] || ''}
                  onChange={(e) => handleChange(denom.value, e.target.value)}
                  placeholder="0"
                  className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-3 text-white text-center focus:outline-none focus:border-blue-500 text-lg"
                />
              </div>
            ))}
          </div>

          {/* Summary */}
          <div className="bg-gray-700 border border-gray-600 rounded-lg p-6">
            <p className="text-gray-400 text-sm mb-1">Efectivo Total en Caja</p>
            <p className="text-4xl font-bold text-green-400">
              ${totalCash.toLocaleString('es-AR')}
            </p>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full bg-green-600 hover:bg-green-700 disabled:bg-gray-600 text-white font-bold py-4 px-4 rounded-lg transition text-lg"
          >
            {isSubmitting ? 'Abriendo caja...' : 'Abrir Caja'}
          </button>
        </form>

        {closings && closings.length > 0 && (
          <button
            type="button"
            onClick={onViewClosings}
            className="w-full mt-4 bg-gray-700 hover:bg-gray-600 text-white font-semibold py-3 px-4 rounded-lg transition"
          >
            Ver Historial de Cierres ({closings.length})
          </button>
        )}
      </div>
    </div>
  );
}

// DASHBOARD SCREEN
function DashboardScreen({ onNavigate, bills, transactions, currentUser }) {
  const totalCash = DENOMINATIONS.reduce((sum, denom) => {
    return sum + (denom.value * (bills[denom.value] || 0));
  }, 0);

  const stats = {
    cashSales: transactions
      .filter(t => t.paymentMethod === PAYMENT_METHODS.CASH)
      .reduce((sum, t) => sum + t.amount, 0),
    transferSales: transactions
      .filter(t => t.paymentMethod === PAYMENT_METHODS.BANK_TRANSFER)
      .reduce((sum, t) => sum + t.amount, 0),
    debitSales: transactions
      .filter(t => t.paymentMethod === PAYMENT_METHODS.DEBIT_CARD)
      .reduce((sum, t) => sum + t.amount, 0),
  };

  const totalSales = stats.cashSales + stats.transferSales + stats.debitSales;

  return (
    <div className="p-6 space-y-8">
      {/* Quick Actions */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <button
          onClick={() => onNavigate('sales')}
          className="bg-blue-600 hover:bg-blue-700 text-white p-8 rounded-xl transition transform hover:scale-105 shadow-lg flex flex-col items-center justify-center gap-3"
        >
          <Plus size={40} />
          <div className="text-center">
            <p className="font-bold text-lg">Nueva Venta</p>
            <p className="text-sm text-blue-200">Registrar transacción</p>
          </div>
        </button>

        <button
          onClick={() => onNavigate('history')}
          className="bg-purple-600 hover:bg-purple-700 text-white p-8 rounded-xl transition transform hover:scale-105 shadow-lg flex flex-col items-center justify-center gap-3"
        >
          <BarChart3 size={40} />
          <div className="text-center">
            <p className="font-bold text-lg">Historial</p>
            <p className="text-sm text-purple-200">{transactions.length} transacciones</p>
          </div>
        </button>

        {currentUser?.role === 'admin' && (
          <button
            onClick={() => onNavigate('audit')}
            className="bg-orange-600 hover:bg-orange-700 text-white p-8 rounded-xl transition transform hover:scale-105 shadow-lg flex flex-col items-center justify-center gap-3"
          >
            <Lock size={40} />
            <div className="text-center">
              <p className="font-bold text-lg">Auditoría</p>
              <p className="text-sm text-orange-200">Registro de cambios</p>
            </div>
          </button>
        )}

        <button
          onClick={() => onNavigate('closing')}
          className="bg-red-600 hover:bg-red-700 text-white p-8 rounded-xl transition transform hover:scale-105 shadow-lg flex flex-col items-center justify-center gap-3"
        >
          <LogOut size={40} />
          <div className="text-center">
            <p className="font-bold text-lg">Cierre de Caja</p>
            <p className="text-sm text-red-200">Finalizar turno</p>
          </div>
        </button>

        <button
          onClick={() => onNavigate('closings-history')}
          className="bg-indigo-600 hover:bg-indigo-700 text-white p-8 rounded-xl transition transform hover:scale-105 shadow-lg flex flex-col items-center justify-center gap-3"
        >
          <Clock size={40} />
          <div className="text-center">
            <p className="font-bold text-lg">Historial de Cierres</p>
            <p className="text-sm text-indigo-200">Turnos anteriores</p>
          </div>
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard label="Efectivo en Caja" value={`$${totalCash.toLocaleString('es-AR')}`} icon={<DollarSign className="text-green-400" size={24} />} />
        <StatCard label="Ventas Total" value={`$${totalSales.toLocaleString('es-AR')}`} icon={<TrendingUp className="text-blue-400" size={24} />} />
        <StatCard label="Transacciones" value={transactions.length} icon={<BarChart3 className="text-purple-400" size={24} />} />
        <StatCard label="Hora" value={new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })} icon={<Clock className="text-yellow-400" size={24} />} />
      </div>

      {/* Payment Method Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-gray-800 border border-gray-700 rounded-lg p-6">
          <p className="text-gray-400 text-sm mb-2">Ventas en Efectivo</p>
          <p className="text-3xl font-bold text-green-400">${stats.cashSales.toLocaleString('es-AR')}</p>
          <p className="text-gray-500 text-xs mt-2">{transactions.filter(t => t.paymentMethod === PAYMENT_METHODS.CASH).length} operaciones</p>
        </div>
        <div className="bg-gray-800 border border-gray-700 rounded-lg p-6">
          <p className="text-gray-400 text-sm mb-2">Transferencias Bancarias</p>
          <p className="text-3xl font-bold text-blue-400">${stats.transferSales.toLocaleString('es-AR')}</p>
          <p className="text-gray-500 text-xs mt-2">{transactions.filter(t => t.paymentMethod === PAYMENT_METHODS.BANK_TRANSFER).length} operaciones</p>
        </div>
        <div className="bg-gray-800 border border-gray-700 rounded-lg p-6">
          <p className="text-gray-400 text-sm mb-2">Tarjeta Débito</p>
          <p className="text-3xl font-bold text-purple-400">${stats.debitSales.toLocaleString('es-AR')}</p>
          <p className="text-gray-500 text-xs mt-2">{transactions.filter(t => t.paymentMethod === PAYMENT_METHODS.DEBIT_CARD).length} operaciones</p>
        </div>
      </div>

      {/* Cash Distribution */}
      <div className="bg-gray-800 border border-gray-700 rounded-lg p-6">
        <h2 className="text-xl font-bold text-white mb-4">Distribución de Efectivo en Caja</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {DENOMINATIONS.map(denom => {
            const count = bills[denom.value] || 0;
            const value = count * denom.value;
            return (
              <div key={denom.value} className="bg-gray-700 rounded-lg p-4 text-center">
                <p className="text-gray-400 text-sm font-semibold">{denom.label}</p>
                <p className="text-2xl font-bold text-white mt-1">{count}</p>
                <p className="text-gray-500 text-xs mt-1">${value.toLocaleString('es-AR')}</p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// STATS CARD COMPONENT
function StatCard({ label, value, icon }) {
  return (
    <div className="bg-gray-800 border border-gray-700 rounded-lg p-4">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-gray-400 text-sm">{label}</p>
          <p className="text-2xl font-bold text-white mt-1">{value}</p>
        </div>
        <div>{icon}</div>
      </div>
    </div>
  );
}

// SALES SCREEN
function SalesScreen({ onNavigate, bills, setBills, transactions, setTransactions, setAuditLog, currentUser, setError, setSuccess, editingTransaction, clearEditing }) {
  const isEditing = !!editingTransaction;
  const [amount, setAmount] = useState(isEditing ? String(editingTransaction.amount) : '');
  const [paymentMethod, setPaymentMethod] = useState(isEditing ? editingTransaction.paymentMethod : PAYMENT_METHODS.CASH);
  const [receivedBills, setReceivedBills] = useState(isEditing && editingTransaction.receivedBills ? { ...editingTransaction.receivedBills } : {});
  const [changeWarning, setChangeWarning] = useState(null);
  const [changeSuggestions, setChangeSuggestions] = useState([]);

  // When editing, revert original inventory impact so change-availability checks reflect pre-sale state
  const effectiveBills = React.useMemo(() => {
    if (!isEditing || editingTransaction.paymentMethod !== PAYMENT_METHODS.CASH) return bills;
    const b = { ...bills };
    DENOMINATIONS.forEach(d => {
      const rcv = editingTransaction.receivedBills?.[d.value] || 0;
      const chg = editingTransaction.changeBreakdown?.[d.value] || 0;
      b[d.value] = (b[d.value] || 0) - rcv + chg;
    });
    return b;
  }, [isEditing, editingTransaction, bills]);

  // Sum of received bills
  const customerPays = DENOMINATIONS.reduce(
    (sum, d) => sum + d.value * (receivedBills[d.value] || 0),
    0
  );

  const adjustBill = (denom, delta) => {
    setReceivedBills(prev => ({
      ...prev,
      [denom]: Math.max(0, (prev[denom] || 0) + delta),
    }));
  };

  // Calculate change
  const change = customerPays > 0 ? Math.max(0, customerPays - parseInt(amount || 0)) : 0;

  // Check if change can be provided
  useEffect(() => {
    if (paymentMethod === PAYMENT_METHODS.CASH && change > 0 && amount) {
      const billsCopy = { ...effectiveBills };
      const canProvideChange = canGiveExactChange(change, billsCopy);
      
      if (!canProvideChange) {
        setChangeWarning(`No se puede dar cambio exacto de $${change.toLocaleString('es-AR')}`);
        setChangeSuggestions(generateSuggestions(change, amount, billsCopy));
      } else {
        setChangeWarning(null);
        setChangeSuggestions([]);
      }
    }
  }, [change, amount, paymentMethod, effectiveBills]);

  const canGiveExactChange = (changeAmount, billsCopy) => {
    if (changeAmount === 0) return true;
    return tryMakeChange(changeAmount, billsCopy, 0);
  };

  const tryMakeChange = (remaining, billsCopy, denomIndex) => {
    if (remaining === 0) return true;
    if (denomIndex >= DENOMINATIONS.length) return false;

    const denom = DENOMINATIONS[denomIndex].value;
    const available = billsCopy[denom] || 0;

    for (let use = 0; use <= available && use * denom <= remaining; use++) {
      billsCopy[denom] -= use;
      if (tryMakeChange(remaining - use * denom, billsCopy, denomIndex + 1)) {
        billsCopy[denom] += use;
        return true;
      }
      billsCopy[denom] += use;
    }

    return false;
  };

  const generateSuggestions = (changeAmount, saleAmount, billsCopy) => {
    const suggestions = [];

    // Suggestion 1: Ask for additional amount
    const smallAdditions = [100, 200, 500];
    smallAdditions.forEach(addition => {
      const newChange = changeAmount + addition;
      if (canGiveExactChange(newChange, { ...billsCopy })) {
        suggestions.push({
          type: 'additional',
          text: `Solicitar ARS ${addition} adicionales (nuevo cambio: $${newChange.toLocaleString('es-AR')})`
        });
      }
    });

    // Suggestion 2: Different bill
    suggestions.push({
      type: 'different_bill',
      text: 'Solicitar un billete diferente'
    });

    // Suggestion 3: Bank transfer
    suggestions.push({
      type: 'bank_transfer',
      text: 'Cambiar a transferencia bancaria',
      action: () => setPaymentMethod(PAYMENT_METHODS.BANK_TRANSFER)
    });

    // Suggestion 4: Debit card
    suggestions.push({
      type: 'debit_card',
      text: 'Cambiar a tarjeta débito',
      action: () => setPaymentMethod(PAYMENT_METHODS.DEBIT_CARD)
    });

    return suggestions.slice(0, 3);
  };

  const handleSubmitSale = (e) => {
    e.preventDefault();

    if (!amount || parseInt(amount) <= 0) {
      setError('Ingrese un monto válido');
      return;
    }

    let changeBreakdown = {};

    if (paymentMethod === PAYMENT_METHODS.CASH) {
      if (customerPays <= 0) {
        setError('Ingrese los billetes recibidos del cliente');
        return;
      }
      if (customerPays < parseInt(amount)) {
        setError('El cliente debe pagar igual o más del monto');
        return;
      }

      if (changeWarning) {
        setError('No se puede dar el cambio. Considere una de las sugerencias');
        return;
      }

      // Start from inventory with the original sale's impact reverted (if editing)
      const newBills = { ...effectiveBills };
      let remainingChange = change;

      for (let i = 0; i < DENOMINATIONS.length && remainingChange > 0; i++) {
        const denom = DENOMINATIONS[i].value;
        const billsToUse = Math.min(Math.floor(remainingChange / denom), newBills[denom] || 0);
        if (billsToUse > 0) {
          newBills[denom] = (newBills[denom] || 0) - billsToUse;
          remainingChange -= billsToUse * denom;
          changeBreakdown[denom] = billsToUse;
        }
      }

      // Add exact received bills from customer
      DENOMINATIONS.forEach(d => {
        const qty = receivedBills[d.value] || 0;
        if (qty > 0) {
          newBills[d.value] = (newBills[d.value] || 0) + qty;
        }
      });

      setBills(newBills);
    } else if (isEditing && editingTransaction.paymentMethod === PAYMENT_METHODS.CASH) {
      // Switching FROM cash to non-cash while editing: just revert original cash impact
      setBills(effectiveBills);
    }

    const baseTransaction = isEditing ? editingTransaction : { id: transactions.length + 1, date: new Date(), status: 'completed' };

    const transaction = {
      ...baseTransaction,
      amount: parseInt(amount),
      paymentMethod,
      change: paymentMethod === PAYMENT_METHODS.CASH ? change : 0,
      customerPaid: paymentMethod === PAYMENT_METHODS.CASH ? customerPays : 0,
      receivedBills: paymentMethod === PAYMENT_METHODS.CASH ? { ...receivedBills } : {},
      changeBreakdown: paymentMethod === PAYMENT_METHODS.CASH ? changeBreakdown : {},
      user: isEditing ? baseTransaction.user : currentUser.name,
      edited: isEditing ? true : baseTransaction.edited,
      lastEditedBy: isEditing ? currentUser.name : undefined,
      lastEditedAt: isEditing ? new Date() : undefined,
    };

    if (isEditing) {
      setTransactions(transactions.map(t => t.id === editingTransaction.id ? transaction : t));
      setAuditLog(prev => [...prev, {
        timestamp: new Date(),
        user: currentUser.name,
        action: 'Editar transacción',
        details: `Transacción #${editingTransaction.id}: $${editingTransaction.amount} → $${transaction.amount}`,
        previousValue: editingTransaction.amount,
        newValue: transaction.amount,
        transactionId: editingTransaction.id
      }]);
      setSuccess(`Transacción #${editingTransaction.id} actualizada`);
      clearEditing();
      onNavigate('history');
      return;
    }

    setTransactions([...transactions, transaction]);
    setAuditLog(prev => [...prev, {
      timestamp: new Date(),
      user: currentUser.name,
      action: 'Nueva venta',
      details: `${paymentMethod} - $${transaction.amount}`,
      transactionId: transaction.id
    }]);

    setSuccess(`Venta registrada exitosamente (#${transaction.id})`);
    setAmount('');
    setReceivedBills({});
    setPaymentMethod(PAYMENT_METHODS.CASH);
  };

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <button onClick={() => { clearEditing(); onNavigate(isEditing ? 'history' : 'dashboard'); }} className="mb-6 text-gray-400 hover:text-white flex items-center gap-2">
        ← Volver
      </button>

      <div className="bg-gray-800 border border-gray-700 rounded-2xl p-8">
        <h1 className="text-3xl font-bold text-white mb-2">{isEditing ? `Editar Venta #${editingTransaction.id}` : 'Registrar Venta'}</h1>
        {isEditing && (
          <div className="mb-6 bg-yellow-900/30 border border-yellow-600 rounded-lg px-4 py-3 text-yellow-200 text-sm">
            Modo edición de administrador. Modifique los campos y confirme para actualizar la transacción. El inventario y los totales se recalcularán automáticamente.
          </div>
        )}

        <form onSubmit={handleSubmitSale} className="space-y-8">
          {/* Amount */}
          <div>
            <label className="block text-lg font-semibold text-gray-300 mb-3">Monto de la Venta (ARS)</label>
            <input
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0"
              min="0"
              className="w-full bg-gray-700 border-2 border-gray-600 rounded-lg px-6 py-4 text-white text-3xl font-bold focus:outline-none focus:border-blue-500 text-center"
            />
          </div>

          {/* Payment Method */}
          <div>
            <label className="block text-lg font-semibold text-gray-300 mb-4">Método de Pago</label>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {[
                { value: PAYMENT_METHODS.CASH, label: 'Efectivo', color: 'green' },
                { value: PAYMENT_METHODS.BANK_TRANSFER, label: 'Transferencia Bancaria', color: 'blue' },
                { value: PAYMENT_METHODS.DEBIT_CARD, label: 'Tarjeta Débito', color: 'purple' },
              ].map(method => (
                <button
                  key={method.value}
                  type="button"
                  onClick={() => {
                    setPaymentMethod(method.value);
                    setChangeWarning(null);
                    setChangeSuggestions([]);
                  }}
                  className={`p-4 rounded-lg font-bold text-lg transition border-2 ${
                    paymentMethod === method.value
                      ? `bg-${method.color}-600 border-${method.color}-500`
                      : 'bg-gray-700 border-gray-600 text-gray-300 hover:border-gray-500'
                  }`}
                >
                  {method.label}
                </button>
              ))}
            </div>
          </div>

          {/* Cash Payment Fields */}
          {paymentMethod === PAYMENT_METHODS.CASH && (
            <div className="space-y-6 bg-gray-700 border border-gray-600 rounded-lg p-6">
              <div>
                <label className="block text-lg font-semibold text-gray-300 mb-3">Billetes del Cliente</label>
                <div className="space-y-2">
                  {DENOMINATIONS.map(denom => {
                    const qty = receivedBills[denom.value] || 0;
                    return (
                      <div key={denom.value} className="flex items-center justify-between bg-gray-600 border border-gray-500 rounded-lg px-4 py-3">
                        <span className="text-white font-semibold text-lg w-28">ARS {denom.value.toLocaleString('es-AR')}</span>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => adjustBill(denom.value, -1)}
                            disabled={qty === 0}
                            className="bg-red-600 hover:bg-red-700 disabled:bg-gray-500 disabled:opacity-50 text-white font-bold w-10 h-10 rounded-lg text-xl flex items-center justify-center"
                          >
                            −
                          </button>
                          <span className="text-white font-bold text-xl w-10 text-center">{qty}</span>
                          <button
                            type="button"
                            onClick={() => adjustBill(denom.value, 1)}
                            className="bg-green-600 hover:bg-green-700 text-white font-bold w-10 h-10 rounded-lg text-xl flex items-center justify-center"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Total Received */}
              <div className="border-2 border-blue-500 bg-blue-900/20 rounded-lg p-4 text-center">
                <p className="text-gray-400 text-sm mb-1">Total Recibido</p>
                <p className="text-3xl font-bold text-blue-300">${customerPays.toLocaleString('es-AR')}</p>
              </div>

              {/* Change Display */}
              {change > 0 && (
                <div className={`border-2 rounded-lg p-6 text-center ${
                  changeWarning ? 'border-red-500 bg-red-900/20' : 'border-green-500 bg-green-900/20'
                }`}>
                  <p className="text-gray-400 text-sm mb-2">Cambio a Entregar</p>
                  <p className={`text-4xl font-bold ${changeWarning ? 'text-red-400' : 'text-green-400'}`}>
                    ${change.toLocaleString('es-AR')}
                  </p>
                  {!changeWarning && (() => {
                    const breakdown = computeChangeBreakdown(change, { ...effectiveBills });
                    if (!breakdown) return null;
                    const entries = Object.entries(breakdown).filter(([, q]) => q > 0);
                    if (entries.length === 0) return null;
                    return (
                      <div className="mt-3 pt-3 border-t border-green-700 text-left">
                        <p className="text-gray-400 text-xs mb-2 text-center">Desglose del cambio:</p>
                        <div className="grid grid-cols-2 gap-1 text-sm text-green-200">
                          {entries.map(([d, q]) => (
                            <div key={d}>{q} × ARS {parseInt(d).toLocaleString('es-AR')}</div>
                          ))}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* Change Warning */}
              {changeWarning && (
                <div className="border-l-4 border-red-500 bg-red-900/20 p-4 rounded">
                  <p className="text-red-300 font-semibold mb-3">{changeWarning}</p>
                  <div className="space-y-2">
                    <p className="text-gray-400 text-sm font-semibold mb-3">Sugerencias:</p>
                    {changeSuggestions.map((suggestion, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={suggestion.action}
                        className="block w-full text-left bg-gray-700 hover:bg-gray-600 rounded-lg p-3 text-gray-300 text-sm transition"
                      >
                        • {suggestion.text}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Submit Button */}
          <button
            type="submit"
            disabled={!amount || (paymentMethod === PAYMENT_METHODS.CASH && customerPays <= 0)}
            className="w-full bg-green-600 hover:bg-green-700 disabled:bg-gray-600 text-white font-bold py-4 px-6 rounded-lg transition text-2xl"
          >
            {isEditing ? 'Guardar Cambios' : 'Registrar Venta'}
          </button>
        </form>
      </div>
    </div>
  );
}

// HISTORY SCREEN
function HistoryScreen({ onNavigate, transactions, currentUser, isAdmin, setTransactions, setAuditLog, auditLog, setError, setSuccess, startEdit }) {
  const [filter, setFilter] = useState('all');
  const [pendingEdit, setPendingEdit] = useState(null);
  const [adminPassword, setAdminPassword] = useState('');

  const filtered = transactions.filter(t => {
    if (filter === 'all') return true;
    return t.paymentMethod === filter;
  });

  const handleEdit = (transaction) => {
    if (!isAdmin) {
      setError('Solo administradores pueden editar transacciones');
      return;
    }
    setPendingEdit(transaction);
    setAdminPassword('');
  };

  const confirmPasswordAndEdit = () => {
    if (adminPassword !== '1234') {
      setError('Contraseña de administrador incorrecta');
      return;
    }
    const t = pendingEdit;
    setPendingEdit(null);
    setAdminPassword('');
    startEdit(t);
  };

  const handleDelete = (transaction) => {
    if (!isAdmin) {
      setError('Solo administradores pueden anular transacciones');
      return;
    }
    
    setTransactions(transactions.filter(t => t.id !== transaction.id));
    setAuditLog(prev => [...prev, {
      timestamp: new Date(),
      user: currentUser.name,
      action: 'Anular transacción',
      details: `Anulada venta de $${transaction.amount}`,
      transactionId: transaction.id
    }]);

    setSuccess('Transacción anulada');
  };

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <button onClick={() => onNavigate('dashboard')} className="mb-6 text-gray-400 hover:text-white flex items-center gap-2">
        ← Volver
      </button>

      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-white mb-4">Historial de Transacciones</h1>
          
          {/* Filters */}
          <div className="flex gap-2 mb-6 flex-wrap">
            {['all', PAYMENT_METHODS.CASH, PAYMENT_METHODS.BANK_TRANSFER, PAYMENT_METHODS.DEBIT_CARD].map(f => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`px-4 py-2 rounded-lg font-semibold transition ${
                  filter === f
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                }`}
              >
                {f === 'all' ? 'Todas' : f === PAYMENT_METHODS.CASH ? 'Efectivo' : f === PAYMENT_METHODS.BANK_TRANSFER ? 'Transferencia' : 'Débito'}
              </button>
            ))}
          </div>
        </div>

        {/* Transactions List */}
        <div className="space-y-3">
          {filtered.length === 0 ? (
            <div className="bg-gray-800 border border-gray-700 rounded-lg p-12 text-center">
              <p className="text-gray-400 text-lg">No hay transacciones</p>
            </div>
          ) : (
            filtered.map(transaction => (
              <div key={transaction.id} className="bg-gray-800 border border-gray-700 rounded-lg p-6">
                <div className="flex justify-between items-start mb-4">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <span className="bg-blue-600 text-white px-3 py-1 rounded font-bold">#{transaction.id}</span>
                      <span className={`px-3 py-1 rounded text-sm font-semibold ${
                        transaction.paymentMethod === PAYMENT_METHODS.CASH ? 'bg-green-900/50 text-green-300' :
                        transaction.paymentMethod === PAYMENT_METHODS.BANK_TRANSFER ? 'bg-blue-900/50 text-blue-300' :
                        'bg-purple-900/50 text-purple-300'
                      }`}>
                        {transaction.paymentMethod === PAYMENT_METHODS.CASH ? 'Efectivo' :
                         transaction.paymentMethod === PAYMENT_METHODS.BANK_TRANSFER ? 'Transferencia' : 'Débito'}
                      </span>
                      {transaction.edited && <span className="text-yellow-400 text-xs font-semibold">EDITADA</span>}
                    </div>
                    <p className="text-gray-400 text-sm">
                      {transaction.date.toLocaleString('es-AR')} • {transaction.user}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-3xl font-bold text-white">${transaction.amount.toLocaleString('es-AR')}</p>
                    {transaction.change > 0 && (
                      <p className="text-sm text-gray-400 mt-1">Cambio: ${transaction.change.toLocaleString('es-AR')}</p>
                    )}
                  </div>
                </div>

                {transaction.paymentMethod === PAYMENT_METHODS.CASH && transaction.receivedBills && Object.values(transaction.receivedBills).some(q => q > 0) && (
                  <div className="bg-gray-700/50 border border-gray-600 rounded-lg p-4 mb-4">
                    <p className="text-gray-300 text-sm font-semibold mb-2">Billetes Entregados por el Cliente:</p>
                    <div className="grid grid-cols-2 gap-1 text-sm text-gray-200 mb-3">
                      {DENOMINATIONS.filter(d => (transaction.receivedBills[d.value] || 0) > 0).map(d => (
                        <div key={d.value}>{transaction.receivedBills[d.value]} × ARS {d.value.toLocaleString('es-AR')}</div>
                      ))}
                    </div>
                    <p className="text-xs text-gray-400">Total Recibido: <span className="text-green-400 font-semibold">${(transaction.customerPaid || 0).toLocaleString('es-AR')}</span></p>
                    {transaction.changeBreakdown && Object.values(transaction.changeBreakdown).some(q => q > 0) && (
                      <div className="mt-3 pt-3 border-t border-gray-600">
                        <p className="text-gray-300 text-sm font-semibold mb-2">Cambio Entregado:</p>
                        <div className="grid grid-cols-2 gap-1 text-sm text-gray-200">
                          {DENOMINATIONS.filter(d => (transaction.changeBreakdown[d.value] || 0) > 0).map(d => (
                            <div key={d.value}>{transaction.changeBreakdown[d.value]} × ARS {d.value.toLocaleString('es-AR')}</div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}


                {isAdmin && (
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleEdit(transaction)}
                      className="flex-1 bg-yellow-600 hover:bg-yellow-700 text-white px-4 py-2 rounded font-semibold text-sm transition"
                    >
                      Editar
                    </button>
                    <button
                      onClick={() => handleDelete(transaction)}
                      className="flex-1 bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded font-semibold text-sm transition"
                    >
                      Anular
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      {/* Password Prompt Modal */}
      {pendingEdit && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-gray-800 border border-gray-700 rounded-lg p-6 max-w-sm w-full">
            <h2 className="text-xl font-bold text-white mb-2">Contraseña de Administrador</h2>
            <p className="text-sm text-gray-400 mb-4">Requerida para editar la transacción #{pendingEdit.id}.</p>
            <input
              type="password"
              value={adminPassword}
              onChange={(e) => setAdminPassword(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') confirmPasswordAndEdit(); }}
              placeholder="Ingrese contraseña"
              className="w-full bg-gray-700 border border-gray-600 rounded px-4 py-2 text-white mb-4"
              autoFocus
            />
            <div className="flex gap-2">
              <button
                onClick={() => { setPendingEdit(null); setAdminPassword(''); }}
                className="flex-1 bg-gray-700 hover:bg-gray-600 text-white px-4 py-2 rounded font-semibold"
              >
                Cancelar
              </button>
              <button
                onClick={confirmPasswordAndEdit}
                className="flex-1 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded font-semibold"
              >
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// AUDIT LOG SCREEN
function AuditLogScreen({ onNavigate, auditLog }) {
  return (
    <div className="p-6 max-w-6xl mx-auto">
      <button onClick={() => onNavigate('dashboard')} className="mb-6 text-gray-400 hover:text-white flex items-center gap-2">
        ← Volver
      </button>

      <div>
        <h1 className="text-3xl font-bold text-white mb-8">Registro de Auditoría</h1>

        {auditLog.length === 0 ? (
          <div className="bg-gray-800 border border-gray-700 rounded-lg p-12 text-center">
            <p className="text-gray-400 text-lg">Sin movimientos registrados</p>
          </div>
        ) : (
          <div className="space-y-3">
            {[...auditLog].reverse().map((log, idx) => (
              <div key={idx} className="bg-gray-800 border border-gray-700 rounded-lg p-4">
                <div className="flex justify-between items-start mb-2">
                  <div>
                    <p className="font-bold text-white">{log.action}</p>
                    <p className="text-sm text-gray-400">{log.user} • {log.timestamp.toLocaleString('es-AR')}</p>
                  </div>
                  <span className="bg-blue-900/50 text-blue-300 px-3 py-1 rounded text-xs font-semibold">
                    #{log.transactionId}
                  </span>
                </div>
                <p className="text-gray-300">{log.details}</p>
                {log.previousValue !== undefined && (
                  <p className="text-xs text-gray-500 mt-2">
                    ${log.previousValue} → ${log.newValue}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// CLOSING SCREEN
function ClosingScreen({ onNavigate, bills, transactions, setAuditLog, currentUser, setError, setSuccess, closings, setClosings, resetSession }) {
  const [countedCash, setCountedCash] = useState('');

  const expectedCash = DENOMINATIONS.reduce((sum, denom) => {
    return sum + (denom.value * (bills[denom.value] || 0));
  }, 0);

  const cashSales = transactions.filter(t => t.paymentMethod === PAYMENT_METHODS.CASH).reduce((s, t) => s + t.amount, 0);
  const transferSales = transactions.filter(t => t.paymentMethod === PAYMENT_METHODS.BANK_TRANSFER).reduce((s, t) => s + t.amount, 0);
  const debitSales = transactions.filter(t => t.paymentMethod === PAYMENT_METHODS.DEBIT_CARD).reduce((s, t) => s + t.amount, 0);

  const counted = parseInt(countedCash) || 0;
  const difference = counted - expectedCash;

  const handleClosing = (e) => {
    e.preventDefault();

    if (!countedCash) {
      setError('Ingrese el efectivo contado');
      return;
    }

    const now = new Date();
    const closingRecord = {
      id: (closings?.length || 0) + 1,
      date: now,
      user: currentUser.name,
      cashSales,
      transferSales,
      debitSales,
      totalSales: cashSales + transferSales + debitSales,
      expectedCash,
      countedCash: counted,
      difference,
      transactionCount: transactions.length,
    };

    setClosings(prev => [...prev, closingRecord]);

    setAuditLog(prev => [...prev, {
      timestamp: now,
      user: currentUser.name,
      action: 'Cierre de caja',
      details: `Esperado: $${expectedCash.toLocaleString('es-AR')}, Contado: $${counted.toLocaleString('es-AR')}, Diferencia: $${difference.toLocaleString('es-AR')}`,
    }]);

    setSuccess(`Caja cerrada. ${difference === 0 ? 'Cuadre perfecto.' : difference > 0 ? `Sobrante: $${difference.toLocaleString('es-AR')}` : `Faltante: $${Math.abs(difference).toLocaleString('es-AR')}`}`);

    // Reset operational data for next shift
    setTimeout(() => {
      resetSession();
    }, 800);
  };

  return (
    <div className="p-6 max-w-2xl mx-auto">
      <button onClick={() => onNavigate('dashboard')} className="mb-6 text-gray-400 hover:text-white flex items-center gap-2">
        ← Volver
      </button>

      <div className="bg-gray-800 border border-gray-700 rounded-2xl p-8">
        <h1 className="text-3xl font-bold text-white mb-8">Cierre de Caja</h1>

        <form onSubmit={handleClosing} className="space-y-6">
          <div className="bg-gray-700 border border-gray-600 rounded-lg p-6">
            <p className="text-gray-400 text-sm mb-2">Efectivo Esperado en Caja</p>
            <p className="text-4xl font-bold text-blue-400">${expectedCash.toLocaleString('es-AR')}</p>
          </div>

          <div>
            <label className="block text-lg font-semibold text-gray-300 mb-3">Efectivo Contado (ARS)</label>
            <input
              type="number"
              value={countedCash}
              onChange={(e) => setCountedCash(e.target.value)}
              placeholder="0"
              min="0"
              className="w-full bg-gray-700 border-2 border-gray-600 rounded-lg px-6 py-4 text-white text-3xl font-bold focus:outline-none focus:border-blue-500 text-center"
            />
          </div>

          {countedCash && (
            <div className={`border-2 rounded-lg p-6 text-center ${
              difference === 0 ? 'border-green-500 bg-green-900/20' :
              difference > 0 ? 'border-blue-500 bg-blue-900/20' :
              'border-red-500 bg-red-900/20'
            }`}>
              <p className="text-gray-400 text-sm mb-2">
                {difference === 0 ? 'Cuadre Perfecto' : difference > 0 ? 'Sobrante' : 'Faltante'}
              </p>
              <p className={`text-4xl font-bold ${
                difference === 0 ? 'text-green-400' :
                difference > 0 ? 'text-blue-400' : 'text-red-400'
              }`}>
                ${Math.abs(difference).toLocaleString('es-AR')}
              </p>
            </div>
          )}

          <div className="bg-gray-700 rounded-lg p-4 space-y-2 text-sm">
            <div className="flex justify-between"><span className="text-gray-400">Ventas en Efectivo:</span><span className="text-green-400 font-semibold">${cashSales.toLocaleString('es-AR')}</span></div>
            <div className="flex justify-between"><span className="text-gray-400">Ventas Transferencia:</span><span className="text-blue-400 font-semibold">${transferSales.toLocaleString('es-AR')}</span></div>
            <div className="flex justify-between"><span className="text-gray-400">Ventas Débito:</span><span className="text-purple-400 font-semibold">${debitSales.toLocaleString('es-AR')}</span></div>
            <div className="flex justify-between pt-2 border-t border-gray-600"><span className="text-gray-400">Transacciones:</span><span className="text-white font-semibold">{transactions.length}</span></div>
          </div>

          <div className="bg-yellow-900/30 border border-yellow-600 rounded-lg p-3 text-yellow-200 text-xs">
            Al cerrar la caja se guardará el registro de cierre y se reiniciarán los datos operativos para un nuevo turno.
          </div>

          <button
            type="submit"
            className="w-full bg-red-600 hover:bg-red-700 text-white font-bold py-4 px-6 rounded-lg transition text-lg"
          >
            Cerrar Caja
          </button>
        </form>
      </div>
    </div>
  );
}

// CLOSINGS HISTORY SCREEN
function ClosingsHistoryScreen({ onNavigate, closings }) {
  return (
    <div className="p-6 max-w-5xl mx-auto">
      <button onClick={() => onNavigate('dashboard')} className="mb-6 text-gray-400 hover:text-white flex items-center gap-2">
        ← Volver
      </button>

      <h1 className="text-3xl font-bold text-white mb-6">Historial de Cierres de Caja</h1>

      {(!closings || closings.length === 0) ? (
        <div className="bg-gray-800 border border-gray-700 rounded-lg p-12 text-center">
          <p className="text-gray-400 text-lg">No hay cierres registrados</p>
        </div>
      ) : (
        <div className="space-y-3">
          {[...closings].reverse().map(c => {
            const d = c.date instanceof Date ? c.date : new Date(c.date);
            return (
              <div key={c.id} className="bg-gray-800 border border-gray-700 rounded-lg p-6">
                <div className="flex justify-between items-start mb-4 flex-wrap gap-2">
                  <div>
                    <div className="flex items-center gap-3 mb-1">
                      <span className="bg-indigo-600 text-white px-3 py-1 rounded font-bold">#{c.id}</span>
                      <span className="text-white font-semibold">{c.user}</span>
                    </div>
                    <p className="text-gray-400 text-sm">
                      {d.toLocaleDateString('es-AR')} • {d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                  <div className={`text-right px-4 py-2 rounded-lg ${
                    c.difference === 0 ? 'bg-green-900/40 text-green-300' :
                    c.difference > 0 ? 'bg-blue-900/40 text-blue-300' :
                    'bg-red-900/40 text-red-300'
                  }`}>
                    <p className="text-xs">{c.difference === 0 ? 'Cuadre perfecto' : c.difference > 0 ? 'Sobrante' : 'Faltante'}</p>
                    <p className="text-2xl font-bold">${Math.abs(c.difference).toLocaleString('es-AR')}</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-sm">
                  <div className="bg-gray-700/50 rounded p-3">
                    <p className="text-gray-400 text-xs">Ventas Efectivo</p>
                    <p className="text-green-400 font-bold">${(c.cashSales || 0).toLocaleString('es-AR')}</p>
                  </div>
                  <div className="bg-gray-700/50 rounded p-3">
                    <p className="text-gray-400 text-xs">Ventas Transferencia</p>
                    <p className="text-blue-400 font-bold">${(c.transferSales || 0).toLocaleString('es-AR')}</p>
                  </div>
                  <div className="bg-gray-700/50 rounded p-3">
                    <p className="text-gray-400 text-xs">Ventas Débito</p>
                    <p className="text-purple-400 font-bold">${(c.debitSales || 0).toLocaleString('es-AR')}</p>
                  </div>
                  <div className="bg-gray-700/50 rounded p-3">
                    <p className="text-gray-400 text-xs">Efectivo Esperado</p>
                    <p className="text-white font-bold">${(c.expectedCash || 0).toLocaleString('es-AR')}</p>
                  </div>
                  <div className="bg-gray-700/50 rounded p-3">
                    <p className="text-gray-400 text-xs">Efectivo Contado</p>
                    <p className="text-white font-bold">${(c.countedCash || 0).toLocaleString('es-AR')}</p>
                  </div>
                  <div className="bg-gray-700/50 rounded p-3">
                    <p className="text-gray-400 text-xs">Transacciones</p>
                    <p className="text-white font-bold">{c.transactionCount ?? 0}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}