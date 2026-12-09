// STATE MANAGEMENT
let budgetData = {
    revenuTotal: 150000,
    categories: []
};

// Start date set to May 2026 to match the user's reference mockup
let currentDate = new Date(2026, 4, 1); // 4 = May in JS Date (0-indexed)

let charts = {
    doughnut: null
};

// French months list
const MONTHS_FR = [
    "janvier", "février", "mars", "avril", "mai", "juin", 
    "juillet", "août", "septembre", "octobre", "novembre", "décembre"
];

// INITIALIZATION
document.addEventListener('DOMContentLoaded', () => {
    loadBudgetData();
    setupEventListeners();
    initEmojiPickers();
});

// UTILITIES
function formatCurrency(amount) {
    // Format currency like: 62 290,90 DA
    const formatted = new Intl.NumberFormat('fr-FR', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    }).format(amount);
    return `${formatted} DA`;
}

function showToast(message, type = 'success') {
    const toast = document.getElementById('app-toast');
    toast.textContent = message;
    toast.className = 'toast';
    toast.classList.add('active', type);
    
    setTimeout(() => {
        toast.classList.remove('active');
    }, 3500);
}

// API CALLS
async function loadBudgetData() {
    try {
        const response = await fetch('/api/budget?t=' + Date.now());
        if (!response.ok) throw new Error("Erreur lors du chargement des données");
        budgetData = await response.json();
        updateUI();
    } catch (e) {
        console.error("Erreur API :", e);
        showToast("Données chargées en mode local.", "error");
    }
}

async function saveBudgetData() {
    try {
        const response = await fetch('/api/budget', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json; charset=utf-8' },
            body: JSON.stringify(budgetData)
        });
        if (!response.ok) throw new Error("Erreur de sauvegarde");
        const result = await response.json();
        if (result.status === 'success') {
            showToast("Modifications sauvegardées avec succès.");
        }
    } catch (e) {
        console.error("Erreur de sauvegarde :", e);
        showToast("Erreur lors de l'enregistrement.", "error");
    }
}

async function resetBudgetData() {
    try {
        const response = await fetch('/api/reset', { method: 'POST' });
        if (!response.ok) throw new Error("Erreur de réinitialisation");
        const result = await response.json();
        if (result.status === 'success') {
            showToast("Données réinitialisées !");
            closeModal('modal-reset-confirm');
            currentDate = new Date(2026, 4, 1); // Reset to May 2026
            await loadBudgetData();
        }
    } catch (e) {
        console.error("Erreur :", e);
        showToast("Échec de la réinitialisation.", "error");
    }
}

// FILTERING HELPERS FOR MONTHS
function getTransactionsForCurrentMonth() {
    const targetYear = currentDate.getFullYear();
    const targetMonth = currentDate.getMonth(); // 0-11
    
    const txList = [];
    budgetData.categories.forEach(cat => {
        cat.depenses.forEach(tx => {
            const txDate = new Date(tx.date);
            if (txDate.getFullYear() === targetYear && txDate.getMonth() === targetMonth) {
                txList.push({
                    ...tx,
                    categoryNom: cat.nom,
                    categoryId: cat.id,
                    categoryCouleur: cat.couleur,
                    categoryEmoji: cat.emoji
                });
            }
        });
    });
    return txList;
}

function getCategorySpentForCurrentMonth(category) {
    const targetYear = currentDate.getFullYear();
    const targetMonth = currentDate.getMonth();
    
    return category.depenses.reduce((acc, tx) => {
        const txDate = new Date(tx.date);
        if (txDate.getFullYear() === targetYear && txDate.getMonth() === targetMonth) {
            return acc + parseFloat(tx.montant);
        }
        return acc;
    }, 0);
}

// UI RENDERING
function updateUI() {
    const year = currentDate.getFullYear();
    const monthIndex = currentDate.getMonth();
    const monthName = MONTHS_FR[monthIndex];
    
    // 1. Update Month Header
    const formattedDate = `${monthName} ${year}`;
    document.getElementById('display-month-year').textContent = formattedDate;
    document.getElementById('distribution-month-badge').textContent = formattedDate;
    document.getElementById('print-month-display').textContent = `Mois de : ${formattedDate}`;
    
    // 2. Set default inputs date
    initDatePicker();
    
    // 3. Populate Category Dropdowns
    populateCategoryDropdowns();
    
    // 4. Calculate KPI values
    const currentTx = getTransactionsForCurrentMonth();
    const totalSpent = currentTx.reduce((acc, tx) => acc + parseFloat(tx.montant), 0);
    const txCount = currentTx.length;
    
    document.getElementById('kpi-spent').textContent = formatCurrency(totalSpent);
    document.getElementById('kpi-spent-sub').textContent = `Total dépensé en ${monthName} ${year}`;
    document.getElementById('kpi-tx-count').textContent = txCount;
    document.getElementById('kpi-tx-sub').textContent = txCount > 1 ? `${txCount} dépenses enregistrées` : `${txCount} dépense enregistrée`;
    
    // Determine major category post
    let maxSpent = 0;
    let majorCategory = null;
    
    budgetData.categories.forEach(cat => {
        const spent = getCategorySpentForCurrentMonth(cat);
        if (spent > maxSpent) {
            maxSpent = spent;
            majorCategory = cat;
        }
    });
    
    const majorPostEl = document.getElementById('kpi-major-post');
    const majorPostSubEl = document.getElementById('kpi-major-post-sub');
    
    if (majorCategory && maxSpent > 0) {
        majorPostEl.textContent = `${majorCategory.emoji} ${majorCategory.nom}`;
        majorPostSubEl.textContent = `${formatCurrency(maxSpent)} dépensés`;
    } else {
        majorPostEl.textContent = "Aucun";
        majorPostSubEl.textContent = "0,00 DA dépensés";
    }
    
    // 5. Render list of categories (Left panel)
    renderCategoryList();
    
    // 6. Render History (Right panel) & custom search
    filterAndRenderHistory();
    
    // 7. Render Infographics (Doughnut Chart + Customized Progress Legend)
    renderDoughnutAndLegend(totalSpent);
}

function initDatePicker() {
    const inputDate = document.getElementById('expense-date');
    if (!inputDate) return;
    
    // If selected month is May 2026, preset date input to 2026-05-25 to mirror reference screenshot
    if (currentDate.getFullYear() === 2026 && currentDate.getMonth() === 4) {
        inputDate.value = "2026-05-25";
    } else {
        const today = new Date();
        const y = currentDate.getFullYear();
        const m = String(currentDate.getMonth() + 1).padStart(2, '0');
        
        let d = "01";
        if (today.getFullYear() === y && today.getMonth() === currentDate.getMonth()) {
            d = String(today.getDate()).padStart(2, '0');
        }
        inputDate.value = `${y}-${m}-${d}`;
    }
}

function populateCategoryDropdowns() {
    const selects = [
        document.getElementById('expense-category'),
        document.getElementById('edit-exp-category')
    ];
    
    selects.forEach(select => {
        if (!select) return;
        select.innerHTML = '';
        budgetData.categories.forEach(cat => {
            select.innerHTML += `<option value="${cat.id}">${cat.emoji} ${cat.nom}</option>`;
        });
    });
}

function renderCategoryList() {
    const container = document.getElementById('category-list-target');
    if (!container) return;
    container.innerHTML = '';
    
    if (budgetData.categories.length === 0) {
        container.innerHTML = `<div class="no-transactions">Aucune catégorie.</div>`;
        return;
    }
    
    budgetData.categories.forEach(cat => {
        const spent = getCategorySpentForCurrentMonth(cat);
        const item = document.createElement('div');
        item.className = 'category-row-item';
        
        item.innerHTML = `
            <div class="category-item-info">
                <div class="cat-item-icon" style="background-color: ${cat.couleur}15; color: ${cat.couleur}">
                    ${cat.emoji}
                </div>
                <div class="cat-item-details">
                    <span class="cat-item-name">${cat.nom}</span>
                    <span class="cat-item-budget">Budget : ${formatCurrency(cat.budget)}</span>
                </div>
            </div>
            <div class="category-item-actions no-print">
                <button class="row-action-btn" onclick="openCategoryEditModal('${cat.id}')" title="Modifier la catégorie">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
                </button>
                <button class="row-action-btn delete" onclick="deleteCategory('${cat.id}')" title="Supprimer la catégorie">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>
                </button>
            </div>
        `;
        container.appendChild(item);
    });
}

function filterAndRenderHistory() {
    const container = document.getElementById('history-table-target');
    if (!container) return;
    container.innerHTML = '';
    
    const searchVal = document.getElementById('history-search').value.toLowerCase().trim();
    let txs = getTransactionsForCurrentMonth();
    
    // Sort transactions by date descending (latest first)
    txs.sort((a, b) => new Date(b.date) - new Date(a.date));
    
    // Apply search filter if active
    if (searchVal !== '') {
        txs = txs.filter(tx => 
            tx.description.toLowerCase().includes(searchVal) || 
            tx.categoryNom.toLowerCase().includes(searchVal) ||
            tx.montant.toString().includes(searchVal)
        );
    }
    
    if (txs.length === 0) {
        container.innerHTML = `<tr><td colspan="5" class="text-center no-transactions">Aucune transaction trouvée</td></tr>`;
        return;
    }
    
    txs.forEach(tx => {
        // Date formatting: YYYY-MM-DD to DD/MM/YYYY
        const dateParts = tx.date.split('-');
        const formattedDate = dateParts.length === 3 ? `${dateParts[2]}/${dateParts[1]}/${dateParts[0]}` : tx.date;
        
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td class="table-desc-cell">${tx.description}</td>
            <td class="table-date-cell">${formattedDate}</td>
            <td>
                <span class="cat-badge" style="background-color: ${tx.categoryCouleur}15; color: ${tx.categoryCouleur}">
                    ${tx.categoryEmoji} ${tx.categoryNom}
                </span>
            </td>
            <td class="table-amount-cell text-right">${formatCurrency(tx.montant)}</td>
            <td class="no-print text-center">
                <div class="actions-cell-wrapper">
                    <button class="row-action-btn" onclick="openExpenseEditModal('${tx.categoryId}', '${tx.id}')" title="Modifier la dépense">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
                    </button>
                    <button class="row-action-btn delete" onclick="deleteExpense('${tx.categoryId}', '${tx.id}')" title="Supprimer la dépense">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>
                    </button>
                </div>
            </td>
        `;
        container.appendChild(tr);
    });
}

// LEGEND & DOUGHNUT RENDERER
function renderDoughnutAndLegend(totalSpent) {
    const legendContainer = document.getElementById('custom-legend-target');
    if (!legendContainer) return;
    legendContainer.innerHTML = '';
    
    const categoriesWithSpent = [];
    budgetData.categories.forEach(cat => {
        const spent = getCategorySpentForCurrentMonth(cat);
        categoriesWithSpent.push({
            cat: cat,
            spent: spent,
            pct: totalSpent > 0 ? (spent / totalSpent) * 100 : 0
        });
    });
    
    // Sort categories descending by actual spent amount
    categoriesWithSpent.sort((a, b) => b.spent - a.spent);
    
    // 1. Render custom legendary items with horizontal progress bar
    categoriesWithSpent.forEach(item => {
        const cat = item.cat;
        const spent = item.spent;
        const pct = item.pct;
        
        const legendBlock = document.createElement('div');
        legendBlock.className = 'legend-item-block';
        legendBlock.innerHTML = `
            <div class="legend-text-row">
                <div class="legend-left-side">
                    <span class="color-dot" style="background-color: ${cat.couleur}"></span>
                    <span class="legend-cat-name">${cat.emoji} ${cat.nom}</span>
                </div>
                <div class="legend-right-side">
                    <span>${formatCurrency(spent)}</span>
                    <span class="legend-pct-val">(${pct.toFixed(1)}%)</span>
                </div>
            </div>
            <div class="legend-progress-track">
                <div class="legend-progress-fill" style="width: ${pct}%; background-color: ${cat.couleur}"></div>
            </div>
        `;
        legendContainer.appendChild(legendBlock);
    });
    
    // 2. Render Doughnut Chart
    if (typeof Chart === 'undefined') return;
    
    const canvas = document.getElementById('chart-doughnut-financia');
    if (!canvas) return;
    
    // Extract labels, data and colors for categories with spent > 0
    const activeItems = categoriesWithSpent.filter(item => item.spent > 0);
    const chartLabels = activeItems.map(item => item.cat.nom);
    const chartData = activeItems.map(item => item.spent);
    const chartColors = activeItems.map(item => item.cat.couleur);
    
    if (charts.doughnut) {
        charts.doughnut.destroy();
    }
    
    if (chartData.length === 0) {
        // Empty placeholder state
        charts.doughnut = new Chart(canvas, {
            type: 'doughnut',
            data: {
                labels: ['Aucune dépense'],
                datasets: [{
                    data: [1],
                    backgroundColor: ['#f1f5f9'],
                    borderColor: ['#cbd5e1'],
                    borderWidth: 1
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: { enabled: false }
                },
                cutout: '75%'
            }
        });
    } else {
        charts.doughnut = new Chart(canvas, {
            type: 'doughnut',
            data: {
                labels: chartLabels,
                datasets: [{
                    data: chartData,
                    backgroundColor: chartColors,
                    borderWidth: 2,
                    borderColor: '#ffffff',
                    hoverOffset: 6
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false }, // we use custom legend
                    tooltip: {
                        callbacks: {
                            label: function(context) {
                                const val = context.raw;
                                const pct = ((val / totalSpent) * 100).toFixed(1);
                                return ` ${context.label}: ${formatCurrency(val)} (${pct}%)`;
                            }
                        }
                    }
                },
                cutout: '75%'
            }
        });
    }
}

// GENERAL EVENT LISTENERS
function setupEventListeners() {
    // 1. Month switches
    document.getElementById('btn-prev-month').addEventListener('click', () => {
        currentDate.setMonth(currentDate.getMonth() - 1);
        updateUI();
    });
    
    document.getElementById('btn-next-month').addEventListener('click', () => {
        currentDate.setMonth(currentDate.getMonth() + 1);
        updateUI();
    });
    
    // 2. Search History
    document.getElementById('history-search').addEventListener('input', filterAndRenderHistory);
    
    // 3. Submit Expense form
    document.getElementById('form-add-expense').addEventListener('submit', (e) => {
        e.preventDefault();
        
        const descInput = document.getElementById('expense-desc');
        const amtInput = document.getElementById('expense-amount');
        const dateInput = document.getElementById('expense-date');
        const catSelect = document.getElementById('expense-category');
        
        const desc = descInput.value.trim();
        const amt = parseFloat(amtInput.value);
        const dateStr = dateInput.value;
        const catId = catSelect.value;
        
        if (desc && !isNaN(amt) && amt > 0 && dateStr && catId) {
            const targetCat = budgetData.categories.find(c => c.id === catId);
            if (targetCat) {
                targetCat.depenses.push({
                    id: 'tx-' + Date.now(),
                    description: desc,
                    montant: amt,
                    date: dateStr
                });
                
                updateUI();
                saveBudgetData();
                
                // Clear inputs
                descInput.value = '';
                amtInput.value = '';
                showToast("Dépense enregistrée.");
            }
        }
    });
    
    // 4. Modal Open triggers
    document.getElementById('btn-add-category').addEventListener('click', () => {
        document.getElementById('new-cat-name').value = '';
        updateEmojiPicker('new-cat-emoji-container', '🏠');
        document.getElementById('new-cat-color').value = '#6366f1';
        document.getElementById('new-cat-budget').value = '';
        openModal('modal-category-create');
    });
    
    document.getElementById('btn-reset').addEventListener('click', () => {
        openModal('modal-reset-confirm');
    });
    
    document.getElementById('btn-confirm-reset-action').addEventListener('click', resetBudgetData);
    
    // 5. Create Category Submit
    document.getElementById('form-create-category').addEventListener('submit', (e) => {
        e.preventDefault();
        
        const name = document.getElementById('new-cat-name').value.trim();
        const emoji = document.getElementById('new-cat-emoji').value.trim();
        const color = document.getElementById('new-cat-color').value;
        const budget = parseFloat(document.getElementById('new-cat-budget').value);
        
        if (name && emoji && color && !isNaN(budget) && budget >= 0) {
            const catId = 'cat-' + Date.now();
            
            budgetData.categories.push({
                id: catId,
                nom: name,
                emoji: emoji,
                couleur: color,
                budget: budget,
                depenses: []
            });
            
            updateUI();
            saveBudgetData();
            closeModal('modal-category-create');
            showToast("Catégorie créée.");
        }
    });
    
    // 6. Edit Category Submit
    document.getElementById('form-edit-category').addEventListener('submit', (e) => {
        e.preventDefault();
        
        const id = document.getElementById('edit-cat-id').value;
        const name = document.getElementById('edit-cat-name').value.trim();
        const emoji = document.getElementById('edit-cat-emoji').value.trim();
        const color = document.getElementById('edit-cat-color').value;
        const budget = parseFloat(document.getElementById('edit-cat-budget').value);
        
        if (id && name && emoji && color && !isNaN(budget) && budget >= 0) {
            const cat = budgetData.categories.find(c => c.id === id);
            if (cat) {
                cat.nom = name;
                cat.emoji = emoji;
                cat.couleur = color;
                cat.budget = budget;
                
                updateUI();
                saveBudgetData();
                closeModal('modal-category-edit');
                showToast("Catégorie mise à jour.");
            }
        }
    });
    
    // 7. Edit Expense Submit
    document.getElementById('form-edit-expense').addEventListener('submit', (e) => {
        e.preventDefault();
        
        const expId = document.getElementById('edit-exp-id').value;
        const oldCatId = document.getElementById('edit-exp-old-cat-id').value;
        const desc = document.getElementById('edit-exp-desc').value.trim();
        const amt = parseFloat(document.getElementById('edit-exp-amount').value);
        const date = document.getElementById('edit-exp-date').value;
        const newCatId = document.getElementById('edit-exp-category').value;
        
        if (expId && oldCatId && desc && !isNaN(amt) && amt > 0 && date && newCatId) {
            const oldCat = budgetData.categories.find(c => c.id === oldCatId);
            if (!oldCat) return;
            
            const txIndex = oldCat.depenses.findIndex(t => t.id === expId);
            if (txIndex === -1) return;
            
            // Remove from old category
            const [tx] = oldCat.depenses.splice(txIndex, 1);
            
            // Modify properties
            tx.description = desc;
            tx.montant = amt;
            tx.date = date;
            
            // Push to new category
            const newCat = budgetData.categories.find(c => c.id === newCatId);
            if (newCat) {
                newCat.depenses.push(tx);
                updateUI();
                saveBudgetData();
                closeModal('modal-expense-edit');
                showToast("Dépense mise à jour.");
            }
        }
    });
    
    // 8. General modal close setups
    document.querySelectorAll('[data-close]').forEach(btn => {
        btn.addEventListener('click', () => {
            const target = btn.getAttribute('data-close');
            closeModal(target);
        });
    });
    
    document.querySelectorAll('.modal-overlay').forEach(overlay => {
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) {
                closeModal(overlay.id);
            }
        });
    });
    
    // 9. Exports
    document.getElementById('btn-export-excel').addEventListener('click', exportToExcel);
    document.getElementById('btn-export-pdf').addEventListener('click', exportToPDF);
}

// EMOJI PICKER IMPLEMENTATION
function updateEmojiPicker(containerId, emoji) {
    const container = document.getElementById(containerId);
    if (!container) return;
    
    // Update hidden input
    const hiddenInput = container.querySelector('input[type="hidden"]');
    if (hiddenInput) {
        hiddenInput.value = emoji;
    }
    
    // Update trigger display
    const selectedSpan = container.querySelector('.selected-emoji');
    if (selectedSpan) {
        selectedSpan.textContent = emoji;
    }
    
    // Update selected class in menu options
    container.querySelectorAll('.emoji-option').forEach(opt => {
        if (opt.textContent.trim() === emoji) {
            opt.classList.add('selected');
        } else {
            opt.classList.remove('selected');
        }
    });
}

function initEmojiPickers() {
    ['new-cat-emoji-container', 'edit-cat-emoji-container'].forEach(containerId => {
        const container = document.getElementById(containerId);
        if (!container) return;
        
        const trigger = container.querySelector('.emoji-picker-trigger');
        
        // Toggle picker visibility
        trigger.addEventListener('click', (e) => {
            e.stopPropagation();
            
            // Close other picker if active
            const otherId = containerId === 'new-cat-emoji-container' ? 'edit-cat-emoji-container' : 'new-cat-emoji-container';
            const otherContainer = document.getElementById(otherId);
            if (otherContainer) {
                otherContainer.classList.remove('active');
            }
            
            container.classList.toggle('active');
        });
        
        // Listen to emoji options click
        container.querySelectorAll('.emoji-option').forEach(opt => {
            opt.addEventListener('click', (e) => {
                e.stopPropagation();
                const selectedEmoji = opt.textContent.trim();
                updateEmojiPicker(containerId, selectedEmoji);
                container.classList.remove('active');
            });
        });
    });
    
    // Close pickers on click outside
    document.addEventListener('click', () => {
        document.querySelectorAll('.emoji-picker-container').forEach(c => {
            c.classList.remove('active');
        });
    });
}

// MODAL ROUTING HELPERS
function openModal(id) {
    document.getElementById(id).classList.add('active');
}

function closeModal(id) {
    document.getElementById(id).classList.remove('active');
}

function openCategoryEditModal(catId) {
    const cat = budgetData.categories.find(c => c.id === catId);
    if (!cat) return;
    
    document.getElementById('edit-cat-id').value = cat.id;
    document.getElementById('edit-cat-name').value = cat.nom;
    updateEmojiPicker('edit-cat-emoji-container', cat.emoji);
    document.getElementById('edit-cat-color').value = cat.couleur;
    document.getElementById('edit-cat-budget').value = cat.budget;
    
    openModal('modal-category-edit');
}

function deleteCategory(catId) {
    const cat = budgetData.categories.find(c => c.id === catId);
    if (!cat) return;
    
    if (confirm(`Êtes-vous sûr de vouloir supprimer la catégorie "${cat.nom}" et toutes ses transactions ?`)) {
        budgetData.categories = budgetData.categories.filter(c => c.id !== catId);
        updateUI();
        saveBudgetData();
        showToast("Catégorie supprimée.");
    }
}

function openExpenseEditModal(catId, txId) {
    const cat = budgetData.categories.find(c => c.id === catId);
    if (!cat) return;
    
    const tx = cat.depenses.find(t => t.id === txId);
    if (!tx) return;
    
    document.getElementById('edit-exp-id').value = tx.id;
    document.getElementById('edit-exp-old-cat-id').value = catId;
    document.getElementById('edit-exp-desc').value = tx.description;
    document.getElementById('edit-exp-amount').value = tx.montant;
    document.getElementById('edit-exp-date').value = tx.date;
    
    populateCategoryDropdowns();
    document.getElementById('edit-exp-category').value = catId;
    
    openModal('modal-expense-edit');
}

function deleteExpense(catId, txId) {
    const cat = budgetData.categories.find(c => c.id === catId);
    if (!cat) return;
    
    if (confirm("Supprimer cette dépense de l'historique ?")) {
        cat.depenses = cat.depenses.filter(t => t.id !== txId);
        updateUI();
        saveBudgetData();
        showToast("Dépense supprimée.");
    }
}

// EXPORTERS
function exportToExcel() {
    if (typeof XLSX === 'undefined') {
        showToast("Librairie d'export Excel indisponible.", "error");
        return;
    }
    
    try {
        const wb = XLSX.utils.book_new();
        
        // Month string
        const monthName = MONTHS_FR[currentDate.getMonth()];
        const year = currentDate.getFullYear();
        
        // Sheet 1: Resume
        const resumeRows = budgetData.categories.map(cat => {
            const spent = getCategorySpentForCurrentMonth(cat);
            return {
                "Catégorie": `${cat.emoji} ${cat.nom}`,
                "Budget Prévu (DA)": cat.budget,
                "Dépenses Réelles (DA)": spent,
                "Écart (DA)": cat.budget - spent,
                "Pourcentage Consommé": cat.budget > 0 ? `${((spent / cat.budget)*100).toFixed(1)}%` : "0%"
            };
        });
        
        const wsResume = XLSX.utils.json_to_sheet(resumeRows);
        XLSX.utils.book_append_sheet(wb, wsResume, "Résumé Budgétaire");
        
        // Sheet 2: Transactions
        const txs = getTransactionsForCurrentMonth();
        const txRows = txs.map(tx => ({
            "Détails": tx.description,
            "Date": tx.date,
            "Catégorie": `${tx.categoryEmoji} ${tx.categoryNom}`,
            "Montant (DA)": parseFloat(tx.montant)
        }));
        
        const wsTx = XLSX.utils.json_to_sheet(txRows);
        XLSX.utils.book_append_sheet(wb, wsTx, "Dépenses Détaillées");
        
        XLSX.writeFile(wb, `Financia_Export_${monthName}_${year}.xlsx`);
        showToast("Export Excel réussi.");
    } catch (e) {
        console.error(e);
        showToast("Erreur lors de l'export Excel.", "error");
    }
}

function exportToPDF() {
    if (typeof html2pdf === 'undefined') {
        showToast("Rendu PDF indisponible.", "error");
        return;
    }
    
    try {
        showToast("Génération du rapport PDF...");
        
        const monthName = MONTHS_FR[currentDate.getMonth()].toUpperCase();
        const year = currentDate.getFullYear();
        const today = new Date();
        const dateGere = `${String(today.getDate()).padStart(2, '0')}/${String(today.getMonth()+1).padStart(2, '0')}/${today.getFullYear()}`;
        
        // Calculate values
        const currentTx = getTransactionsForCurrentMonth();
        // Sort transactions by date descending (latest first)
        currentTx.sort((a, b) => new Date(b.date) - new Date(a.date));
        
        const totalSpent = currentTx.reduce((acc, tx) => acc + parseFloat(tx.montant), 0);
        const txCount = currentTx.length;
        
        let maxSpent = 0;
        let majorCategory = null;
        budgetData.categories.forEach(cat => {
            const spent = getCategorySpentForCurrentMonth(cat);
            if (spent > maxSpent) {
                maxSpent = spent;
                majorCategory = cat;
            }
        });
        
        const majorPostText = majorCategory && maxSpent > 0 ? `${majorCategory.emoji} ${majorCategory.nom}` : "-";
        
        // 1. Create temporary off-screen container
        const printContainer = document.createElement('div');
        printContainer.className = 'pdf-report-page';
        
        // 2. Build Header
        let headerHtml = `
            <div class="pdf-header">
                <div class="pdf-header-left">
                    <h1>Financia</h1>
                    <p>Rapport Mensuel de Gestion Financière</p>
                </div>
                <div class="pdf-header-right">
                    <div class="pdf-month-title">${monthName} ${year}</div>
                    <p>Généré le ${dateGere}</p>
                    <p>Devise officielle : Dinar Algérien (DA)</p>
                </div>
            </div>
        `;
        
        // 3. Build KPIs
        let kpisHtml = `
            <div class="pdf-kpis-row">
                <div class="pdf-kpi-card">
                    <span class="pdf-kpi-label">TOTAL DES DÉPENSES</span>
                    <span class="pdf-kpi-value">${formatCurrency(totalSpent)}</span>
                </div>
                <div class="pdf-kpi-card">
                    <span class="pdf-kpi-label">TRANSACTIONS</span>
                    <span class="pdf-kpi-value">${txCount} ${txCount > 1 ? 'opérations' : 'opération'}</span>
                </div>
                <div class="pdf-kpi-card">
                    <span class="pdf-kpi-label">POSTE PRINCIPAL</span>
                    <span class="pdf-kpi-value">${majorPostText}</span>
                </div>
            </div>
        `;
        
        // 4. Build Repartition
        let repartitionHtml = `
            <div class="pdf-section-title">RÉPARTITION PAR CATÉGORIE</div>
            <div class="pdf-repartition-list">
        `;
        
        const categoriesWithSpent = [];
        budgetData.categories.forEach(cat => {
            const spent = getCategorySpentForCurrentMonth(cat);
            categoriesWithSpent.push({
                cat: cat,
                spent: spent,
                pct: totalSpent > 0 ? (spent / totalSpent) * 100 : 0
            });
        });
        
        // Sort by spent descending
        categoriesWithSpent.sort((a, b) => b.spent - a.spent);
        
        categoriesWithSpent.forEach(item => {
            const cat = item.cat;
            const spent = item.spent;
            const pct = item.pct;
            
            repartitionHtml += `
                <div class="pdf-rep-item">
                    <div class="pdf-rep-text-row">
                        <span class="pdf-rep-name">${cat.emoji} ${cat.nom}</span>
                        <span class="pdf-rep-amount">${formatCurrency(spent)} <span class="pdf-rep-pct">(${pct.toFixed(1)}%)</span></span>
                    </div>
                    <div class="pdf-rep-progress-track">
                        <div class="pdf-rep-progress-fill" style="width: ${pct}%; background-color: ${cat.couleur}"></div>
                    </div>
                </div>
            `;
        });
        repartitionHtml += `</div>`;
        
        // 5. Build History Table
        let tableRowsHtml = '';
        currentTx.forEach(tx => {
            const dateParts = tx.date.split('-');
            const formattedDate = dateParts.length === 3 ? `${dateParts[2]}/${dateParts[1]}/${dateParts[0]}` : tx.date;
            
            // Format number without the "DA" suffix to match the Montant (DA) header
            const amtFormatted = new Intl.NumberFormat('fr-FR', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2
            }).format(tx.montant);
            
            tableRowsHtml += `
                <tr>
                    <td class="pdf-tbl-desc">${tx.description}</td>
                    <td class="pdf-tbl-date">${formattedDate}</td>
                    <td class="pdf-tbl-cat">${tx.categoryEmoji} ${tx.categoryNom}</td>
                    <td class="pdf-tbl-amount">${amtFormatted}</td>
                </tr>
            `;
        });
        
        let tableHtml = `
            <div class="pdf-section-title">DÉTAIL EXHAUSTIF DES DÉPENSES</div>
            <table class="pdf-history-table">
                <thead>
                    <tr>
                        <th style="text-align: left; width: 40%;">Désignation / Libellé</th>
                        <th style="text-align: left; width: 15%;">Date</th>
                        <th style="text-align: left; width: 25%;">Catégorie</th>
                        <th style="text-align: right; width: 20%;">Montant (DA)</th>
                    </tr>
                </thead>
                <tbody>
                    ${tableRowsHtml || '<tr><td colspan="4" style="text-align: center; color: #94a3b8; padding: 2rem;">Aucune transaction ce mois-ci.</td></tr>'}
                </tbody>
            </table>
        `;
        
        // Assemble all HTML blocks
        printContainer.innerHTML = headerHtml + kpisHtml + repartitionHtml + tableHtml;
        
        // html2pdf Options
        const opt = {
            margin:       [0.4, 0.4, 0.4, 0.4],
            filename:     `Financia_Rapport_${monthName.toLowerCase()}_${year}.pdf`,
            image:        { type: 'jpeg', quality: 0.98 },
            html2canvas:  { 
                scale: 2.5, 
                useCORS: true, 
                backgroundColor: '#ffffff'
            },
            jsPDF:        { unit: 'in', format: 'letter', orientation: 'portrait' }
        };
        
        // Print from the generated node
        html2pdf().from(printContainer).set(opt).save().then(() => {
            showToast("Rapport PDF sauvegardé !");
        }).catch(err => {
            console.error("Erreur html2pdf :", err);
            showToast("Erreur lors de la génération.", "error");
        });
        
    } catch (e) {
        console.error("Erreur PDF :", e);
        showToast("Erreur d'export PDF.", "error");
    }
}
