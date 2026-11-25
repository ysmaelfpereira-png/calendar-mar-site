// Feriados nacionais brasileiros (fixos)
const FERIADOS_FIXOS = [
    '01-01', // Ano Novo
    '04-21', // Tiradentes
    '05-01', // Dia do Trabalho
    '09-07', // Independência
    '10-12', // Nossa Senhora Aparecida
    '11-02', // Finados
    '11-15', // Proclamação da República
    '12-25'  // Natal
];

// Estados possíveis para um dia
const DAY_STATES = {
    NORMAL: 'normal',
    WORK: 'work',
    OFF: 'off',
    EXTRA: 'extra'
};

// Estado da aplicação
let state = {
    currentYear: new Date().getFullYear(),
    daysData: {},
    currentSchedule: null,
    savedSchedules: JSON.parse(localStorage.getItem('savedSchedules')) || [],
    notes: JSON.parse(localStorage.getItem('calendarNotes')) || {},
    currentMonthView: null,
    currentEditingNotes: null
};

// Variáveis globais
let feriadosMoveis = {};
let currentPage = 'main';

// ====== NAVEGAÇÃO DE ANO - CORRIGIDA E FINAL ======
function updateYearDisplay() {
    document.getElementById('displayYear').textContent = state.currentYear;
    const prev = document.getElementById('prevYearDisplay');
    const next = document.getElementById('nextYearDisplay');
    if (prev) prev.textContent = state.currentYear - 1;
    if (next) next.textContent = state.currentYear + 1;
}

function changeYear(delta) {
    state.currentYear += delta;
    calculateMoveableHolidays(state.currentYear);
    renderCalendars();
    updateCounters();
}

function rebindYearNavigationButtons() {
    const prevBtn = document.getElementById('prevYearBtn');
    const nextBtn = document.getElementById('nextYearBtn');

    // Remove todos os listeners antigos clonando os botões
    if (prevBtn) prevBtn.replaceWith(prevBtn.cloneNode(true));
    if (nextBtn) nextBtn.replaceWith(nextBtn.cloneNode(true));

    // Re-adiciona os listeners
    document.getElementById('prevYearBtn')?.addEventListener('click', () => changeYear(-1));
    document.getElementById('nextYearBtn')?.addEventListener('click', () => changeYear(1));

    updateYearDisplay();
}

// ===== INICIALIZAÇÃO =====
document.addEventListener('DOMContentLoaded', function () {
   
    //rebindYearNavigationButtons();
        // Monta o menu inferior imediatamente, antes das demais inicializações
    setupBottomMenu();
    initializeApp();
    setupEventListeners();
    renderCalendars(); // já chama rebindYearNavigationButtons() no final
    updateCurrentDate();
    updateCounters();

    setupBottomMenu();
    setupMobileScaleMenu();
    setupTouchGestures();
        // Exibe os botões imediatamente na primeira abertura
    switchPage('main');
});

function initializeApp() {
    loadDaysData();
    calculateMoveableHolidays(state.currentYear);
    setupScheduleMenu();
}

// ===== EVENT LISTENERS (SEM DUPLICAÇÃO NOS BOTÕES DE ANO!) =====
function setupEventListeners() {
    // REMOVA OS LISTENERS DE ANO DAQUI! (já estão no rebindYearNavigationButtons)
    document.getElementById('startDate').valueAsDate = new Date();
    document.getElementById('generateScaleBtn').addEventListener('click', toggleSidebar);
    document.getElementById('btnGenerate').addEventListener('click', generateScale);
    document.getElementById('saveCalendarBtn').addEventListener('click', () => showSavePage());
    document.getElementById('clearMarksBtn').addEventListener('click', clearAllMarks);
    document.getElementById('schedulesBtn').addEventListener('click', toggleSchedulesMenu);
    document.getElementById('saveCurrentSchedule').addEventListener('click', saveCurrentSchedule);

    document.getElementById('overlay').addEventListener('click', closeSidebar);

    document.getElementById('backFromSavePage').addEventListener('click', () => switchPage('main'));
    document.getElementById('backToCalendar').addEventListener('click', () => switchPage('main'));

    document.getElementById('savePageAsPdf').addEventListener('click', saveAsPdf);
    document.getElementById('savePageAsImage').addEventListener('click', saveAsImage);
    document.getElementById('saveMonthPdf').addEventListener('click', saveMonthAsPdf);

    document.getElementById('prevMonthBtn').addEventListener('click', () => changeMonth(-1));
    document.getElementById('nextMonthBtn').addEventListener('click', () => changeMonth(1));

    document.getElementById('notesModalClose').addEventListener('click', hideNotesModal);
    document.getElementById('notesModalCancel').addEventListener('click', hideNotesModal);
    document.getElementById('notesModalSave').addEventListener('click', saveNotes);

    document.getElementById('notesModal').addEventListener('click', function (e) {
        if (e.target === this) hideNotesModal();
    });

    document.addEventListener('click', function (e) {
        const menu = document.getElementById('schedulesMenu');
        const btn = document.getElementById('schedulesBtn');
        if (menu && btn && !menu.contains(e.target) && !btn.contains(e.target)) {
            menu.classList.remove('show');
        }
    });

    window.addEventListener('popstate', initializePageVisibility);
    window.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && (currentPage === 'save' || currentPage === 'month')) {
            switchPage('main');
        }
    });
}
//===NAVEGAÇÃO POR GESTOS TOUCH====
function setupTouchGestures() {
    let touchStartX = 0;
    let touchStartY = 0;
    let initialScrolly= 0;
    let initialScrollx= 0;

    const minSwipeDistance = 80; // Distância mínima para considerar um swipe
    const verticalRatio= 1.3;
    // Elementos no quais os gesto não devem ser aplicados
    const ignoredElements = ['button', 'a', 'input', 'textarea', 'select', '.cell', '.notes-link', 'bottom-menu', '.sidebar','#overlay','#notesModal','#scaleMobileMenu','#scaleOverlay','.schedule-menu'].join(',');
    
    document.addEventListener('touchstart', function (event) {
        if (event.touches.length!==1) return; // Apenas um dedo
        const target = event.target;
        // não interfere em botões , campos,links dias e menus
        if (target.closest(ignoredElements)){
            touchstartY = null;
            return;
        }
        touchStartX = event.touches[0].clientX;
        touchStartY = event.touches[0].clientY;

        initialScrollY= window.scrollY;
        initialScrollX= window.scrollX;
    },{ passive: true });

    document.addEventListener('touchend', function (event) {
        if (touchStartX === null || touchStartY === undefined) return;

        const touchEndX = event.changedTouches[0].clientX;
        const touchEndY = event.changedTouches[0].clientY;

        const deltaX = touchEndX - touchStartX;
        const deltaY = touchEndY - touchStartY;

        const absX = Math.abs(deltaX);
        const absY = Math.abs(deltaY);

        //Ignora movimentos curtos e diagonais  
        if(
            absY < minSwipeDistance ||
            absY < absX * verticalRatio
        ) {
            touchStartY = null;
            return
        }

        //Se Houver rolagem da pagina ,não navega
        if(
            window.scrollY !== initialScrollY ||
            window.scrollX !== initialScrollX
        ){
            touchStartY = null;
            return;
        }

        //Ignora paginas diferentes do caledário
        if (currentPage == 'main') {
            //dedo pra cima : proximo ano 
            //dedo paara baixo : ano anterior
            changeYear(deltaY < 0 ? 1 : -1);
        }else if (currentPage == 'month') {
            //dedo pra cima : proximo mes
            //dedo para baixo: mes anterior
            changeMonth(deltaY < 0 ? 1 : -1);
        }
        touchStartY = null;
    },{ passive: true });

    document.addEventListener('touchcancel', function () {
        touchStartY = null;
    },{ passive: true });
}


// ===== RENDER CALENDARS - COM REBIND OBRIGATÓRIO NO FINAL =====
function renderCalendars() {
    const calendarsContainer = document.getElementById('calendars');
    const yearDisplay = document.getElementById('displayYear');

    yearDisplay.textContent = state.currentYear;
    calendarsContainer.innerHTML = '';

    for (let month = 0; month < 12; month++) {
        calendarsContainer.appendChild(createMonthElement(month, state.currentYear));
    }

    updateCounters();

    // ESSA LINHA É A SALVAÇÃO: limpa listeners antigos e adiciona novos
    rebindYearNavigationButtons();
}


function createMonthElement(month, year) {
    const monthDiv = document.createElement('div');
    monthDiv.className = 'month';
    
    const monthNames = [
        'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
        'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
    ];

    const header = document.createElement('div');
    header.className = 'head';
    header.textContent = monthNames[month];
    header.addEventListener('click', () => showMonthPage(month, year));
    
    const grid = document.createElement('div');
    grid.className = 'grid';
    
    // Dias da semana
    const weekDays = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
    weekDays.forEach(day => {
        const dayElement = document.createElement('div');
        dayElement.className = 'w';
        dayElement.textContent = day;
        grid.appendChild(dayElement);
    });

    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    
    // Células vazias para o início do mês
    for (let i = 0; i < firstDay; i++) {
        const emptyCell = document.createElement('div');
        emptyCell.className = 'cell empty';
        grid.appendChild(emptyCell);
    }

    // Dias do mês
    for (let day = 1; day <= daysInMonth; day++) {
        const cell = createDayCell(day, month, year);
        grid.appendChild(cell);
    }

    monthDiv.appendChild(header);
    monthDiv.appendChild(grid);
    
    return monthDiv;
}

function createDayCell(day, month, year) {
    const cell = document.createElement('div');
    cell.className = 'cell';
    
    const date = new Date(year, month, day);
    const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    
    // Verifica se é hoje
    const today = new Date();
    if (date.getDate() === today.getDate() && 
        date.getMonth() === today.getMonth() && 
        date.getFullYear() === today.getFullYear()) {
        cell.classList.add('today');
    }

    // Verifica se é feriado
    if (isHoliday(date)) {
        const holidayIndicator = document.createElement('div');
        holidayIndicator.className = 'holiday-indicator';
        cell.appendChild(holidayIndicator);
    }

    cell.textContent = day;
    
    // Aplica estado salvo se existir
    if (state.daysData[dateKey]) {
        cell.classList.add(state.daysData[dateKey].state);
    }

    // Tooltip para informações
    const tooltip = document.createElement('div');
    tooltip.className = 'tooltip';
    tooltip.textContent = getDayTooltip(date, state.daysData[dateKey]);
    cell.appendChild(tooltip);

    cell.addEventListener('click', () => toggleDayState(cell, dateKey, date));
    
    return cell;
}

function getDayTooltip(date, dayData) {
    const parts = [];
    
    if (isHoliday(date)) {
        parts.push('Feriado');
    }
    
    if (dayData) {
        if (dayData.state === DAY_STATES.WORK) parts.push('Trabalho');
        else if (dayData.state === DAY_STATES.OFF) parts.push('Folga');
        else if (dayData.state === DAY_STATES.EXTRA) parts.push('Extra');
        
        if (dayData.notes) parts.push('📝 Com notas');
    }
    
    return parts.length > 0 ? parts.join(' • ') : 'Dia normal';
}

// ===== GERENCIAMENTO DE ESTADOS DOS DIAS =====
function toggleDayState(cell, dateKey, date) {
    const currentState = state.daysData[dateKey]?.state || DAY_STATES.NORMAL;
    let nextState;

    // Ciclo: normal → trabalho → folga → extra → normal
    switch (currentState) {
        case DAY_STATES.NORMAL:
            nextState = DAY_STATES.WORK;
            break;
        case DAY_STATES.WORK:
            nextState = DAY_STATES.OFF;
            break;
        case DAY_STATES.OFF:
            nextState = DAY_STATES.EXTRA;
            break;
        case DAY_STATES.EXTRA:
            nextState = DAY_STATES.NORMAL;
            break;
        default:
            nextState = DAY_STATES.WORK;
    }

    // Remove todas as classes de estado
    cell.classList.remove(DAY_STATES.WORK, DAY_STATES.OFF, DAY_STATES.EXTRA);
    
    if (nextState !== DAY_STATES.NORMAL) {
        cell.classList.add(nextState);
        state.daysData[dateKey] = {
            state: nextState,
            date: date.toISOString()
        };
    } else {
        delete state.daysData[dateKey];
    }

    // Atualiza tooltip
    const tooltip = cell.querySelector('.tooltip');
    if (tooltip) {
        tooltip.textContent = getDayTooltip(date, state.daysData[dateKey]);
    }

    saveDaysData();
    updateCounters();
}

function updateCounters() {
    let workCount = 0;
    let offCount = 0;
    let extraCount = 0;

    const year = String(state.currentYear);

    Object.entries(state.daysData).forEach(([dateKey, day]) => {
        if (!dateKey.startsWith(year + '-')) {
            return; // Ignora anos diferentes
        }

        if (day.state === DAY_STATES.WORK) {
            workCount++;
        } else if (day.state === DAY_STATES.OFF) {
            offCount++;
        } else if (day.state === DAY_STATES.EXTRA) {
            extraCount++;
        }
    });

    document.getElementById('workCount').textContent = workCount;
    document.getElementById('offCount').textContent = offCount;
    document.getElementById('extraCount').textContent = extraCount;
}

 
// ===== GERENCIAMENTO DE PÁGINAS =====
function switchPage(page, data = {}) {
    // Oculta todas as páginas
    document.getElementById('mainPage').style.display = 'none';
    document.getElementById('savePage').style.display = 'none';
    document.getElementById('monthPage').style.display = 'none';

    // Mostra a página solicitada
    switch (page) {
        case 'main':
            document.getElementById('mainPage').style.display = 'flex';
            currentPage = 'main';
            break;

        case 'save':
            document.getElementById('savePage').style.display = 'block';
            currentPage = 'save';
            setupSavePage();
            break;

        case 'month':
            document.getElementById('monthPage').style.display = 'block';
            currentPage = 'month';
            state.currentMonthView = {
                month: data.month,
                year: data.year
            };
            renderLargeMonth(data.month, data.year);
            break;
    }

    // Atualiza os botões do cabeçalho e menu inferior
    updateHeaderButtonsVisibility();
    updateBottomMenu();
}
/* function switchPage(page, data = {}) {
    // Oculta todas as páginas
    document.getElementById('mainPage').style.display = 'none';
    document.getElementById('savePage').style.display = 'none';
    document.getElementById('monthPage').style.display = 'none';
        // Mostra a página solicitada
    switch(page) {
        case 'main':
            document.getElementById('mainPage').style.display = 'flex';
            currentPage = 'main';
            break;
        case 'save':
            document.getElementById('savePage').style.display = 'block';
            currentPage = 'save';
            setupSavePage();
            break;
        case 'month':
            document.getElementById('monthPage').style.display = 'block';
            currentPage = 'month';
            state.currentMonthView = { month: data.month, year: data.year };
            renderLargeMonth(data.month, data.year);
            break;
    }
    
    updateHeaderButtonsVisibility();
    updateBottomMenu();
} */

function updateHeaderButtonsVisibility() {
    const schedulesBtn = document.getElementById('schedulesBtn');
    const generateScaleBtn = document.getElementById('generateScaleBtn');
    const saveCalendarBtn = document.getElementById('saveCalendarBtn');
    const clearMarksBtn = document.getElementById('clearMarksBtn');
    const yearNav = document.getElementById('yearNav');

    const isOtherPage =
        currentPage === 'save' || currentPage === 'month';

    [schedulesBtn, generateScaleBtn, saveCalendarBtn,
     clearMarksBtn, yearNav].forEach(element => {
        if (element) {
            element.classList.toggle('hide-on-other-pages', isOtherPage);
        }
    });
}

/* function updateHeaderButtonsVisibility() {
    const schedulesBtn = document.getElementById('schedulesBtn');
    const generateScaleBtn = document.getElementById('generateScaleBtn');
    const yearNav = document.getElementById('yearNav');
    const isSavePage = document.getElementById('savePage').style.display === 'block';
    const isMonthPage = document.getElementById('monthPage').style.display === 'block';
    
    if (schedulesBtn && generateScaleBtn) {
        if (isSavePage || isMonthPage) {
            schedulesBtn.classList.add('hide-on-other-pages');
            generateScaleBtn.classList.add('hide-on-other-pages');
            yearNav.classList.add('hide-on-other-pages');
        } else {
            schedulesBtn.classList.remove('hide-on-other-pages');
            generateScaleBtn.classList.remove('hide-on-other-pages');
            yearNav.classList.remove('hide-on-other-pages');
        }
    }
} */
function initializePageVisibility() {
    document.getElementById('mainPage').style.display = 'flex';
    document.getElementById('savePage').style.display = 'none';
    document.getElementById('monthPage').style.display = 'none';

    currentPage = 'main';

    updateHeaderButtonsVisibility();
    updateBottomMenu();
}
 
// ===== SIDEBAR E GERAÇÃO DE ESCALA =====
function toggleSidebar() {
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('overlay');
    
    sidebar.classList.toggle('open');
    overlay.classList.toggle('active');
}

function closeSidebar() {
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('overlay');
    
    sidebar.classList.remove('open');
    overlay.classList.remove('active');
}

function generateScale() {
    const workDaysInput = Number.parseInt(document.getElementById('workDays').value, 10);
    const offDaysInput = Number.parseInt(document.getElementById('offDays').value, 10);
    const startDateStr = document.getElementById('startDate').value;

    // Validação sem caixas de alerta.
    if (!startDateStr || !Number.isNaN(workDaysInput) && workDaysInput < 1 ||
        !Number.isNaN(offDaysInput) && offDaysInput < 1 ||
        Number.isNaN(workDaysInput) || Number.isNaN(offDaysInput)) {
        return;
    }

    const [year, month, day] = startDateStr.split('-').map(Number);
    const startDate = new Date(year, month - 1, day, 12);

    if (
        Number.isNaN(startDate.getTime()) ||
        startDate.getFullYear() !== year ||
        startDate.getMonth() !== month - 1 ||
        startDate.getDate() !== day
    ) {
        return;
    }

    document.body.classList.add('generating');

    try {
        // Sempre substitui a escala anterior pela nova.
        state.daysData = {};

        // Cria o ciclo completo: X dias de trabalho + Y dias de folga.
        const cycle = [
            ...Array(workDaysInput).fill(DAY_STATES.WORK),
            ...Array(offDaysInput).fill(DAY_STATES.OFF)
        ];

        // Gera um ano completo a partir da data selecionada.
        const isLeapYear = (year) =>
            (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

        const daysInOneYear =
            isLeapYear(year) ||
            (month > 2 && isLeapYear(year + 1))
                ? 366
                : 365;

        const currentDate = new Date(startDate);
        let cycleIndex = 0;

        for (let i = 0; i < daysInOneYear; i++) {
            const dateKey = [
                currentDate.getFullYear(),
                String(currentDate.getMonth() + 1).padStart(2, '0'),
                String(currentDate.getDate()).padStart(2, '0')
            ].join('-');

            state.daysData[dateKey] = {
                state: cycle[cycleIndex % cycle.length],
                date: new Date(currentDate).toISOString()
            };

            cycleIndex++;
            currentDate.setDate(currentDate.getDate() + 1);
        }

        saveDaysData();
        calculateMoveableHolidays(state.currentYear);
        renderCalendars();
        updateCounters();

        // Fecha a janela de geração após concluir a escala.
        closeSidebar();
    } catch (error) {
        console.error('Erro ao gerar escala:', error);
    } finally {
        document.body.classList.remove('generating');
    }
}

function clearAllMarks() {
    if (confirm('Tem certeza que deseja limpar todas as marcações do calendário?')) {
        state.daysData = {};
        saveDaysData();
        renderCalendars();
    }
}

// ===== DATA ATUAL =====
function updateCurrentDate() {
    const now = new Date();
    const options = { 
        weekday: 'long', 
        year: 'numeric', 
        month: 'long', 
        day: 'numeric' 
    };
    
    const dateDisplay = document.getElementById('currentDateDisplay');
    dateDisplay.textContent = now.toLocaleDateString('pt-BR', options);
    
    // Atualiza a cada minuto
    setTimeout(updateCurrentDate, 60000);
}

// ===== PÁGINA DE SALVAR =====
function showSavePage() {
    switchPage('save');
}

function setupSavePage() {
    const savePage = document.getElementById('savePage');
    const scale = calculateOptimalScale();
    
    if (scale < 1) {
        savePage.style.transform = `scale(${scale})`;
        savePage.style.transformOrigin = 'top center';
    }
    
    const savePageTitle = document.getElementById('savePageTitle');
    const savePageSubtitle = document.getElementById('savePageSubtitle');
    
    savePageTitle.textContent = `Calendário ${state.currentYear}`;
    
    const scheduleName = state.currentSchedule?.name || findCurrentScheduleName();
    if (scheduleName) {
        savePageSubtitle.textContent = `Escala: ${scheduleName}`;
        savePageSubtitle.style.display = 'block';
    } else {
        savePageSubtitle.style.display = 'none';
    }
    
    renderSaveCalendars();
}

function findCurrentScheduleName() {
    if (!state.savedSchedules.length) return null;
    
    // Converte os dados atuais para string para comparação
    const currentDataStr = JSON.stringify(state.daysData);
    
    // Procura por uma escala salva que corresponda aos dados atuais
    for (let schedule of state.savedSchedules) {
        const scheduleDataStr = JSON.stringify(schedule.daysData);
        if (scheduleDataStr === currentDataStr) {
            return schedule.name;
        }
    }
    
    return null;
}

function renderSaveCalendars() {
    const container = document.getElementById('saveCalendars');
    container.innerHTML = '';
    
    const monthNames = [
        'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
        'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
    ];
    
    // Cria um container grid para todos os meses
    container.className = 'save-calendars';
    
    for (let monthIndex = 0; monthIndex < 12; monthIndex++) {
        const monthDiv = createSaveMonthElement(monthIndex, state.currentYear, monthNames[monthIndex]);
        container.appendChild(monthDiv);
    }
}

function createSaveMonthElement(month, year, monthName) {
    const monthDiv = document.createElement('div');
    monthDiv.className = 'save-month';
    
    const header = document.createElement('div');
    header.className = 'head';
    header.textContent = monthName;
    
    const grid = document.createElement('div');
    grid.className = 'grid';
    
    // Dias da semana
    const weekDays = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
    weekDays.forEach(day => {
        const dayElement = document.createElement('div');
        dayElement.className = 'w';
        dayElement.textContent = day;
        grid.appendChild(dayElement);
    });

    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    
    // Células vazias para o início do mês
    for (let i = 0; i < firstDay; i++) {
        const emptyCell = document.createElement('div');
        emptyCell.className = 'cell empty';
        grid.appendChild(emptyCell);
    }

    // Dias do mês
    for (let day = 1; day <= daysInMonth; day++) {
        const cell = createSaveDayCell(day, month, year);
        grid.appendChild(cell);
    }

    monthDiv.appendChild(header);
    monthDiv.appendChild(grid);
    
    return monthDiv;
}

function createSaveDayCell(day, month, year) {
    const cell = document.createElement('div');
    cell.className = 'cell';
    
    const date = new Date(year, month, day);
    const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    
    cell.textContent = day;
    
    // Aplica estado salvo se existir
    if (state.daysData[dateKey]) {
        cell.classList.add(state.daysData[dateKey].state);
    }

    return cell;
}

// ===== PÁGINA DE MÊS INDIVIDUAL =====
function showMonthPage(month, year) {
    switchPage('month', { month, year });
}

function renderLargeMonth(month, year) {
    const container = document.getElementById('largeMonthContainer');
    const titleElement = document.getElementById('monthTitleText');
    
    const monthNames = [
        'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
        'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
    ];
    
    titleElement.textContent = `${monthNames[month]} ${year}`;
    container.innerHTML = '';
    
    const grid = document.createElement('div');
    grid.className = 'grid';
    
    // Dias da semana - versões longa e curta
    const weekDaysLong = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
    const weekDaysShort = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
    
    weekDaysLong.forEach((day, index) => {
        const dayElement = document.createElement('div');
        dayElement.className = 'w';
        
        // Versão longa (desktop)
        const longSpan = document.createElement('span');
        longSpan.className = 'long-text';
        longSpan.textContent = day;
        
        // Versão curta (mobile)
        const shortSpan = document.createElement('span');
        shortSpan.className = 'short-text';
        shortSpan.textContent = weekDaysShort[index];
        
        dayElement.appendChild(longSpan);
        dayElement.appendChild(shortSpan);
        grid.appendChild(dayElement);
    });

    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    
    // Células vazias para o início do mês
    for (let i = 0; i < firstDay; i++) {
        const emptyCell = document.createElement('div');
        emptyCell.className = 'cell empty';
        grid.appendChild(emptyCell);
    }

    // Dias do mês
    for (let day = 1; day <= daysInMonth; day++) {
        const cell = createLargeDayCell(day, month, year);
        grid.appendChild(cell);
    }
    
    container.appendChild(grid);
}

function createLargeDayCell(day, month, year) {
    const cell = document.createElement('div');
    cell.className = 'cell';
    
    const date = new Date(year, month, day);
    const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    
    // Número do dia
    const dayNumber = document.createElement('div');
    dayNumber.className = 'day-number';
    dayNumber.textContent = day;
    cell.appendChild(dayNumber);
    
    // Verifica se é hoje
    const today = new Date();
    if (date.getDate() === today.getDate() && 
        date.getMonth() === today.getMonth() && 
        date.getFullYear() === today.getFullYear()) {
        cell.classList.add('today');
    }

    // Verifica se é feriado
    if (isHoliday(date)) {
        const holidayIndicator = document.createElement('div');
        holidayIndicator.className = 'holiday-indicator-large';
        holidayIndicator.title = 'Feriado';
        cell.appendChild(holidayIndicator);
    }

    // Aplica estado salvo se existir
    if (state.daysData[dateKey]) {
        cell.classList.add(state.daysData[dateKey].state);
    }

    // Link para notas
    const notesLink = document.createElement('a');
    notesLink.className = 'notes-link';
    notesLink.href = 'javascript:void(0)';
    
    const hasNotes = state.notes[dateKey] && state.notes[dateKey].trim() !== '';
    if (hasNotes) {
        notesLink.classList.add('has-notes');
        notesLink.textContent = 'Notas';
        notesLink.title = state.notes[dateKey];
    } else {
        notesLink.textContent = '+ Notas';
    }
    
    notesLink.addEventListener('click', (e) => {
        e.stopPropagation();
        showNotesModal(dateKey, date);
    });
    
    cell.appendChild(notesLink);

    cell.addEventListener('click', () => toggleDayState(cell, dateKey, date));
    
    return cell;
}

function changeMonth(delta) {
    if (!state.currentMonthView) return;
    
    let { month, year } = state.currentMonthView;
    month += delta;
    
    if (month < 0) {
        month = 11;
        year--;
    } else if (month > 11) {
        month = 0;
        year++;
    }
    
    state.currentMonthView = { month, year };
    renderLargeMonth(month, year);
}

// ===== EXPORTAÇÃO PDF/IMAGEM =====
async function saveAsPdf() {
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF('p', 'mm', 'a4');
    
    const element = document.getElementById('savePage');
    
    // Adiciona classe para ocultar elementos
    element.classList.add('generating-pdf');
    
    try {
        const canvas = await html2canvas(element, {
            scale: 2,
            useCORS: true,
            logging: false,
            onclone: function(clonedDoc) {
                // Oculta elementos no clone para captura
                const saveActions = clonedDoc.querySelector('.save-actions');
                const saveFooter = clonedDoc.querySelector('.save-footer');
                
                if (saveActions) saveActions.classList.add('hide-on-save');
                if (saveFooter) saveFooter.classList.add('hide-on-save');
            }
        });
        
        const imgData = canvas.toDataURL('image/png');
        const imgWidth = 210; // A4 width in mm
        const pageHeight = 295; // A4 height in mm
        const imgHeight = canvas.height * imgWidth / canvas.width;
        
        let heightLeft = imgHeight;
        let position = 0;
        
        pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
        heightLeft -= pageHeight;
        
        while (heightLeft >= 0) {
            position = heightLeft - imgHeight;
            pdf.addPage();
            pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
            heightLeft -= pageHeight;
        }
        
        pdf.save(`calendario-marinha-${state.currentYear}.pdf`);
    } catch (error) {
        console.error('Erro ao gerar PDF:', error);
        alert('Erro ao gerar PDF. Tente novamente.');
    } finally {
        // Remove a classe após a geração
        element.classList.remove('generating-pdf');
    }
}

async function saveAsImage() {
    const element = document.getElementById('savePage');
    
    // Adiciona classe para ocultar elementos
    element.classList.add('generating-pdf');
    
    if (window.innerWidth <= 768) {
        element.classList.add('compact-view');
        element.style.transform = 'scale(1)';
        element.style.padding = '2mm';
    }
    
    try {
        const canvas = await html2canvas(element, {
            scale: 2,
            useCORS: true,
            logging: false,
            width: 210 * 3.78, // Largura fixa para A4
            height: 297 * 3.78, // Altura fixa para A4
            onclone: function(clonedDoc) {
                // Oculta elementos no clone para captura
                const saveActions = clonedDoc.querySelector('.save-actions');
                const saveFooter = clonedDoc.querySelector('.save-footer');
                
                if (saveActions) saveActions.classList.add('hide-on-save');
                if (saveFooter) saveFooter.classList.add('hide-on-save');
                
                // Força estilo compacto no clone
                if (window.innerWidth <= 768) {
                    const savePage = clonedDoc.getElementById('savePage');
                    savePage.classList.add('compact-view');
                    savePage.style.transform = 'scale(1)';
                    savePage.style.padding = '2mm';
                }
            }
        });
        
        const link = document.createElement('a');
        link.download = `calendario-do-Mar-${state.currentYear}.png`;
        link.href = canvas.toDataURL();
        link.click();
    } catch (error) {
        console.error('Erro ao gerar imagem:', error);
        alert('Erro ao gerar imagem. Tente novamente.');
    } finally {
        // Remove a classe após a geração
        element.classList.remove('generating-pdf');
        element.style.transform = '';
        element.style.padding = '';
    }
}

async function saveMonthAsPdf() {
    if (!state.currentMonthView) return;
    
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF('p', 'mm', 'a4');
    
    const element = document.getElementById('monthPage');
    const monthNames = [
        'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
        'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
    ];
    
    const fileName = `calendario-${monthNames[state.currentMonthView.month]}-${state.currentMonthView.year}.pdf`;
    
    try {
        const canvas = await html2canvas(element, {
            scale: 2,
            useCORS: true,
            logging: false
        });
        
        const imgData = canvas.toDataURL('image/png');
        const imgWidth = 210;
        const imgHeight = canvas.height * imgWidth / canvas.width;
        
        pdf.addImage(imgData, 'PNG', 0, 0, imgWidth, imgHeight);
        pdf.save(fileName);
    } catch (error) {
        console.error('Erro ao gerar PDF do mês:', error);
        alert('Erro ao gerar PDF. Tente novamente.');
    }
}

function calculateOptimalScale() {
    const screenWidth = window.innerWidth;
    if (screenWidth <= 360) return 0.65;
    if (screenWidth <= 480) return 0.75;
    if (screenWidth <= 768) return 0.85;
    return 1;
}

// ===== MENU DE ESCALAS SALVAS =====
function setupScheduleMenu() {
    updateSchedulesMenu();
}

function toggleSchedulesMenu() {
    const menu = document.getElementById('schedulesMenu');
    menu.classList.toggle('show');
}

function updateSchedulesMenu() {
    const list = document.getElementById('savedSchedulesList');
    if (!list) return;
    
    list.innerHTML = '';
    
    if (state.savedSchedules.length === 0) {
        const emptyMsg = document.createElement('div');
        emptyMsg.style.padding = '10px 16px';
        emptyMsg.style.color = '#666';
        emptyMsg.style.fontSize = '0.9rem';
        emptyMsg.textContent = 'Nenhuma escala salva';
        list.appendChild(emptyMsg);
        return;
    }
    
    state.savedSchedules.forEach((schedule, index) => {
        const button = document.createElement('button');
        button.innerHTML = `<span>📅</span> ${schedule.name}`;
        button.addEventListener('click', () => loadSchedule(index));
        
        const deleteBtn = document.createElement('button');
        deleteBtn.innerHTML = `<span>🗑️</span> Excluir`;
        deleteBtn.style.fontSize = '0.8rem';
        deleteBtn.style.padding = '6px 12px';
        deleteBtn.style.marginLeft = '10px';
        deleteBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            deleteSchedule(index);
        });
        
        button.style.display = 'flex';
        button.style.justifyContent = 'space-between';
        button.style.alignItems = 'center';
        button.appendChild(deleteBtn);
        list.appendChild(button);
    });
}

function saveCurrentSchedule() {
    const name = prompt('Digite um nome para esta escala:');
    if (!name) return;
    
    const schedule = {
        name: name,
        date: new Date().toISOString(),
        daysData: { ...state.daysData },
        year: state.currentYear
    };
    
    state.savedSchedules.push(schedule);
    localStorage.setItem('savedSchedules', JSON.stringify(state.savedSchedules));
    updateSchedulesMenu();
    
    alert('Escala salva com sucesso!');
}

function loadSchedule(index) {
    const schedule = state.savedSchedules[index];
    if (!schedule) return;
    
    state.daysData = { ...schedule.daysData };
    state.currentYear = schedule.year || state.currentYear;
    
    saveDaysData();
    calculateMoveableHolidays(state.currentYear);
    renderCalendars();
    updateSchedulesMenu();
    
    toggleSchedulesMenu();
}

function deleteSchedule(index) {
    if (confirm('Tem certeza que deseja excluir esta escala?')) {
        state.savedSchedules.splice(index, 1);
        localStorage.setItem('savedSchedules', JSON.stringify(state.savedSchedules));
        updateSchedulesMenu();
    }
}

// ===== NOTAS =====
function showNotesModal(dateKey, date) {
   const modal = document.getElementById('notesModal');
    const title = document.getElementById('notesModalTitle');
    const textarea = document.getElementById('notesModalTextarea');
    
    const dateStr = date.toLocaleDateString('pt-BR', { 
        weekday: 'long', 
        year: 'numeric', 
        month: 'long', 
        day: 'numeric' 
    });
    
    title.textContent = `Notas - ${dateStr}`;
    textarea.value = state.notes[dateKey] || '';
    state.currentEditingNotes = dateKey;
    
    // Foco no textarea e abre teclado virtual em mobile
    modal.classList.add('show');
    setTimeout(() => {
        textarea.focus();
        // Rolagem suave para o modal em mobile
        if (window.innerWidth <= 768) {
            modal.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
    }, 100);
}

function hideNotesModal() {
    const modal = document.getElementById('notesModal');
    modal.classList.remove('show');
    state.currentEditingNotes = null;
}

function saveNotes() {
    if (!state.currentEditingNotes) return;
    
    const textarea = document.getElementById('notesModalTextarea');
    state.notes[state.currentEditingNotes] = textarea.value.trim();
    
    localStorage.setItem('calendarNotes', JSON.stringify(state.notes));
    hideNotesModal();
    
    // Atualiza a visualização do mês se estiver na página de mês
    if (state.currentMonthView) {
        renderLargeMonth(state.currentMonthView.month, state.currentMonthView.year);
    }
}

// ===== MENU MOBILE DE ESCALA =====
function setupMobileScaleMenu() {
    // Cria o menu mobile de escala se não existir
    if (!document.getElementById('scaleMobileMenu')) {
        const menuHTML = `
            <div class="scale-overlay" id="scaleOverlay"></div>
            <div class="scale-mobile-menu" id="scaleMobileMenu">
                <h3>Gerenciar Escalas</h3>
                <div class="scale-mobile-actions">
                    <button class="scale-mobile-btn" id="mobileGenerateScale">
                        <span>⚙️</span> Gerar Nova Escala
                    </button>
                    <button class="scale-mobile-btn" id="mobileViewSchedules">
                        <span>📋</span> Ver Escalas Salvas
                    </button>
                    <button class="scale-mobile-btn" id="mobileSaveSchedule">
                        <span>💾</span> Salvar Escala Atual
                    </button>
                    <button class="scale-mobile-btn secondary" id="mobileCloseScaleMenu">
                        <span>❌</span> Fechar
                    </button>
                </div>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', menuHTML);
        
        // Configura os event listeners
        setupMobileScaleListeners();
    }
}

function setupMobileScaleListeners() {
    const mobileScaleBtn = document.getElementById('mobileScaleBtn');
    const scaleOverlay = document.getElementById('scaleOverlay');
    const scaleMobileMenu = document.getElementById('scaleMobileMenu');
    
    // Botão que abre o menu
    if (mobileScaleBtn) {
        mobileScaleBtn.addEventListener('click', showMobileScaleMenu);
    }
    
    // Overlay para fechar
    if (scaleOverlay) {
        scaleOverlay.addEventListener('click', hideMobileScaleMenu);
    }
    
    // Botões do menu
    const mobileGenerateScale = document.getElementById('mobileGenerateScale');
    const mobileViewSchedules = document.getElementById('mobileViewSchedules');
    const mobileSaveSchedule = document.getElementById('mobileSaveSchedule');
    const mobileCloseScaleMenu = document.getElementById('mobileCloseScaleMenu');
    
    if (mobileGenerateScale) {
        mobileGenerateScale.addEventListener('click', function() {
            hideMobileScaleMenu();
            toggleSidebar();
        });
    }
    
    if (mobileViewSchedules) {
        mobileViewSchedules.addEventListener('click', function() {
            hideMobileScaleMenu();
            toggleSchedulesMenu();
        });
    }
    
    if (mobileSaveSchedule) {
        mobileSaveSchedule.addEventListener('click', function() {
            hideMobileScaleMenu();
            saveCurrentSchedule();
        });
    }
    
    if (mobileCloseScaleMenu) {
        mobileCloseScaleMenu.addEventListener('click', hideMobileScaleMenu);
    }
}

function showMobileScaleMenu() {
    const scaleOverlay = document.getElementById('scaleOverlay');
    const scaleMobileMenu = document.getElementById('scaleMobileMenu');
    
    if (scaleOverlay && scaleMobileMenu) {
        scaleOverlay.classList.add('show');
        scaleMobileMenu.classList.add('show');
    }
}

function hideMobileScaleMenu() {
    const scaleOverlay = document.getElementById('scaleOverlay');
    const scaleMobileMenu = document.getElementById('scaleMobileMenu');
    
    if (scaleOverlay && scaleMobileMenu) {
        scaleOverlay.classList.remove('show');
        scaleMobileMenu.classList.remove('show');
    }
}
// ===== FUNÇÕES QUE ESTAVAM FALTANDO =====

// Função para calcular feriados móveis (Páscoa, Carnaval, etc.)
function calculateMoveableHolidays(year) {
    // Cálculo da Páscoa (algoritmo de Gauss)
    const a = year % 19;
    const b = Math.floor(year / 100);
    const c = year % 100;
    const d = Math.floor(b / 4);
    const e = b % 4;
    const f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4);
    const k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31);
    const day = ((h + l - 7 * m + 114) % 31) + 1;

    const easter = new Date(year, month - 1, day);
    
    feriadosMoveis = {
        carnaval: new Date(easter.getTime() - 47 * 24 * 60 * 60 * 1000), // 47 dias antes da Páscoa
        sextaSanta: new Date(easter.getTime() - 2 * 24 * 60 * 60 * 1000), // 2 dias antes
        pascoa: easter,
        corpusChristi: new Date(easter.getTime() + 60 * 24 * 60 * 60 * 1000) // 60 dias depois
    };
}

// Função para verificar se uma data é feriado
function isHoliday(date) {
    const monthDay = `${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    
    // Verifica feriados fixos
    if (FERIADOS_FIXOS.includes(monthDay)) {
        return true;
    }
    
    // Verifica feriados móveis
    for (const [key, holidayDate] of Object.entries(feriadosMoveis)) {
        if (date.getDate() === holidayDate.getDate() && 
            date.getMonth() === holidayDate.getMonth() && 
            date.getFullYear() === holidayDate.getFullYear()) {
            return true;
        }
    }
    
    return false;
}

// Funções para gerenciar dados no localStorage
function loadDaysData() {
    const saved = localStorage.getItem('calendarDaysData');
    if (saved) {
        state.daysData = JSON.parse(saved);
    }
}

function saveDaysData() {
    localStorage.setItem('calendarDaysData', JSON.stringify(state.daysData));
}

// ===== MENU FIXO INFERIOR =====
function setupBottomMenu() {
    updateBottomMenu();
}

function updateBottomMenu() {
   const bottomMenuContent = document.getElementById('bottomMenuContent');
    if (!bottomMenuContent) return;

    let buttons = [];

if (currentPage === 'main') {
    buttons = [
        {
            text: 'Gerar',
            icon: '⚙️',
            action: () => toggleSidebar()
        },
        {
            text: 'Salvar',
            icon: '💾',
            action: () => showSavePage()
        },
        {
            text: 'Limpar',
            icon: '🗑️',
            action: () => clearAllMarks()
        }
    ];
} else if (currentPage === 'save') {
        buttons = [
            { text: 'Voltar', icon: '⬅️', action: () => switchPage('main') },
            { text: 'PDF', icon: '📄', action: () => saveAsPdf() },
            { text: 'Imagem', icon: '🖼️', action: () => saveAsImage() }
        ];
} else if (currentPage === 'month') {
        buttons = [
            { text: 'Voltar', icon: '⬅️', action: () => switchPage('main') },
            { text: 'Salvar', icon: '📄', action: () => saveMonthAsPdf() }
        ];
}

    bottomMenuContent.innerHTML = buttons.map(btn => 
        `<button class="bottom-menu-btn">
            <span>${btn.icon}</span>
            <span class="btn-text">${btn.text}</span>
         </button>`
    ).join('');

    // Adiciona os eventos depois de inserir
    bottomMenuContent.querySelectorAll('.bottom-menu-btn').forEach((b, i) => {
        b.addEventListener('click', buttons[i].action);
    });

    document.getElementById('bottomMenu').style.display = buttons.length > 0 ? 'block' : 'none';
}

// ===== SUPORTE MOBILE =====
document.addEventListener('backbutton', function() {
    if (currentPage === 'save' || currentPage === 'month') {
        switchPage('main');
    } else {
        // Sai do app (em contexto de app nativo)
        if (navigator.app && navigator.app.exitApp) {
            navigator.app.exitApp();
        }
    }
}, false);

















