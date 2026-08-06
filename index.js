// Global variables to store loaded data and state
let dashboardData = null;
let filteredRawData = []; // Data filtered by global period
let currentPage = 1;
const itemsPerPage = 15;
let currentSort = { key: 'date', direction: 'desc' };

// Active states
let selectedDrilldownTeam = '1실1팀';
let selectedEmployee = '';
let currentTeamChartType = 'main'; // 'main' or 'detail'
let currentRankChartType = 'main'; // 'main' or 'detail'
let isCompareMode = false;
let isChatbotOpen = false;

// Chatbot History
let chatHistory = []; // { role: 'user'|'model', text: string }

// Chart instances
let teamChartInstance = null;
let rankChartInstance = null;
let teamDetailChartInstance = null;
let employeeTrendChartInstance = null;

// Unified palette colors for chart items
const chartColors = [
    'rgba(59, 130, 246, 0.85)',   // Blue
    'rgba(139, 92, 246, 0.85)',  // Purple
    'rgba(16, 185, 129, 0.85)',  // Green
    'rgba(244, 63, 94, 0.85)',    // Rose
    'rgba(245, 158, 11, 0.85)',   // Orange
    'rgba(14, 165, 233, 0.85)',   // Light Blue
    'rgba(236, 72, 153, 0.85)',   // Pink
    'rgba(107, 114, 128, 0.85)',  // Gray
    'rgba(20, 184, 166, 0.85)',   // Teal
    'rgba(234, 179, 8, 0.85)',    // Yellow
    'rgba(99, 102, 241, 0.85)',   // Indigo
    'rgba(217, 70, 239, 0.85)',   // Fuchsia
    'rgba(45, 212, 191, 0.85)',   // Mint
    'rgba(251, 113, 133, 0.85)',  // Coral
    'rgba(163, 230, 53, 0.85)',   // Lime
    'rgba(192, 132, 252, 0.85)',  // Light Purple
    'rgba(147, 197, 253, 0.85)',  // Light Blue 2
    'rgba(253, 186, 116, 0.85)',  // Light Orange
    'rgba(110, 231, 183, 0.85)',  // Light Green
    'rgba(209, 213, 219, 0.85)'   // Slate Gray
];
const chartBorders = chartColors.map(c => c.replace('0.85', '1.0'));

// Simple markdown to HTML parser for analysis text
function parseMarkdown(mdText) {
    if (!mdText) return "";
    let html = mdText;
    
    // Replace headings (### Title)
    html = html.replace(/###\s+(.*)/g, '<h3>$1</h3>');
    
    // Replace bold (**text**)
    html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    
    // Replace list items starting with -
    html = html.replace(/^\s*-\s+(.*)/gm, '<li>$1</li>');
    
    // Replace numbered lists starting with 1.
    html = html.replace(/^\s*\d+\.\s+(.*)/gm, '<li>$1</li>');
    
    // Convert consecutive list elements
    html = html.replace(/(<li>.*<\/li>)/gs, '<ul>$1</ul>');
    
    // Replace paragraph break
    html = html.replace(/\n\n/g, '</p><p>');
    
    // Replace single line breaks
    html = html.replace(/\n/g, '<br>');
    
    return html;
}

// ----------------- DATA LOADING & INITIALIZATION ----------------- //

document.addEventListener('DOMContentLoaded', () => {
    lucide.createIcons();
    
    // Load API Key from local storage if exists
    const savedApiKey = localStorage.getItem('gemini_api_key');
    if (savedApiKey) {
        document.getElementById('gemini-api-key').value = savedApiKey;
    }
    
    // Setup initial welcome messages for chatbot
    renderChatbotWelcome();
    
    fetch('data.json')
        .then(response => {
            if (!response.ok) throw new Error("Failed to fetch data.json.");
            return response.json();
        })
        .then(data => {
            dashboardData = data;
            
            // Set dynamic max/min for date pickers based on data
            const dates = Array.from(new Set(data.raw_data.map(d => d.date))).sort();
            if (dates.length > 0) {
                const minDate = dates[0];
                const maxDate = dates[dates.length - 1];
                
                const pickers = ['global-date-start', 'global-date-end', 'compare-date-start', 'compare-date-end'];
                pickers.forEach(id => {
                    const el = document.getElementById(id);
                    if (el) {
                        el.min = minDate;
                        el.max = maxDate;
                    }
                });
                
                document.getElementById('global-date-start').value = minDate;
                document.getElementById('global-date-end').value = maxDate;
                
                // Set comparison defaults (last 3 days vs all)
                document.getElementById('compare-date-start').value = dates[Math.max(0, dates.length - 4)];
                document.getElementById('compare-date-end').value = maxDate;
            }
            
            // Populate employee dropdown
            populateEmployeeDropdown();
            
            // Apply Initial Filters & Render everything
            handleGlobalFilterChange();
            
            // Load Analysis contents (static pre-made summaries)
            document.getElementById('text-analyze-team').innerHTML = parseMarkdown(data.team_insights);
            document.getElementById('text-analyze-rank').innerHTML = parseMarkdown(data.rank_insights);
            
            // Setup Analysis Button events
            document.getElementById('btn-analyze-team').addEventListener('click', () => togglePanel('team'));
            document.getElementById('btn-analyze-rank').addEventListener('click', () => togglePanel('rank'));
        })
        .catch(err => {
            console.error("Error loading dashboard data:", err);
            alert("대시보드 데이터를 로드하지 못했습니다. 로컬 서버 구동을 점검하세요.");
        });
});

// Populate list of employees in dropdown alphabetical order
function populateEmployeeDropdown() {
    const select = document.getElementById('employee-select');
    if (!select || !dashboardData) return;
    
    select.innerHTML = '';
    const employees = Array.from(new Set(dashboardData.raw_data.map(item => item.name))).sort();
    
    employees.forEach(emp => {
        const option = document.createElement('option');
        option.value = emp;
        // Lookup team and rank to label options nicely
        const empRecord = dashboardData.raw_data.find(r => r.name === emp);
        option.innerText = `${emp} (${empRecord.team} / ${empRecord.rank})`;
        select.appendChild(option);
    });
    
    if (employees.length > 0) {
        selectedEmployee = employees[0];
    }
}

// ----------------- GEMINI API KEY CONTROLS ----------------- //

window.handleApiKeyInput = function() {
    const key = document.getElementById('gemini-api-key').value.trim();
    localStorage.setItem('gemini_api_key', key);
};

window.toggleKeyVisibility = function() {
    const input = document.getElementById('gemini-api-key');
    const btn = document.getElementById('btn-toggle-key-visibility');
    
    if (input.type === 'password') {
        input.type = 'text';
        btn.innerHTML = `<i data-lucide="eye-off"></i>`;
    } else {
        input.type = 'password';
        btn.innerHTML = `<i data-lucide="eye"></i>`;
    }
    lucide.createIcons();
};

// ----------------- FILTER MASTER CONTROLLERS ----------------- //

// Triggered when global dates change, comparison checkbox changes, etc.
window.handleGlobalFilterChange = function() {
    if (!dashboardData) return;
    
    const startVal = document.getElementById('global-date-start').value;
    const endVal = document.getElementById('global-date-end').value;
    
    // Filter raw data for main analysis
    filteredRawData = dashboardData.raw_data.filter(item => {
        return item.date >= startVal && item.date <= endVal;
    });
    
    // Refresh Stats Cards
    refreshStatsCards();
    
    // Refresh Main Charts
    renderTeamChart();
    renderRankChart();
    
    // Refresh Sub-panels
    renderTeamDrilldown();
    renderEmployeeTrend();
    
    // Refresh Table
    applyTableFilters();
};

// Toggle comparison inputs visibility and trigger chart refresh
window.toggleCompareMode = function() {
    isCompareMode = document.getElementById('compare-mode-toggle').checked;
    const row = document.getElementById('compare-date-picker-row');
    
    if (isCompareMode) {
        row.classList.add('show');
    } else {
        row.classList.remove('show');
    }
    
    // Refresh charts to reflect comparison layouts
    renderTeamChart();
    renderRankChart();
};

// Recalculate stats cards based on CURRENT FILTERED date range
function refreshStatsCards() {
    if (filteredRawData.length === 0) {
        document.getElementById('stat-total-time').innerText = '0 H';
        document.getElementById('stat-total-employees').innerText = '0 명';
        document.getElementById('stat-total-clients').innerText = '0 개';
        document.getElementById('stat-overtime-ratio').innerText = '0 %';
        document.getElementById('stat-overtime-hours').innerText = '0H 연장 근무';
        return;
    }
    
    const totalMinutes = filteredRawData.reduce((sum, item) => sum + item.minutes, 0);
    const totalHours = Math.round(totalMinutes / 60);
    document.getElementById('stat-total-time').innerText = `${totalHours.toLocaleString()} H`;
    document.getElementById('stat-total-count').innerHTML = `<i data-lucide="trending-up"></i> 총 ${filteredRawData.length.toLocaleString()}건 기록`;
    
    const employees = new Set(filteredRawData.map(item => item.name));
    document.getElementById('stat-total-employees').innerText = `${employees.size} 명`;
    
    const clients = new Set(filteredRawData.map(item => item.client).filter(c => c && c !== "-"));
    document.getElementById('stat-total-clients').innerText = `${clients.size} 개`;
    
    const overtimeMinutes = filteredRawData.filter(item => item.type === '연장').reduce((sum, item) => sum + item.minutes, 0);
    const overtimeRatio = totalMinutes > 0 ? ((overtimeMinutes / totalMinutes) * 100).toFixed(1) : 0;
    document.getElementById('stat-overtime-ratio').innerText = `${overtimeRatio} %`;
    document.getElementById('stat-overtime-hours').innerText = `${Math.round(overtimeMinutes / 60)}H 연장 근무 등록`;
    
    lucide.createIcons();
}

// ----------------- CHART 1: TEAM COMPARISON (WITH PERIOD CONTRAST) ----------------- //

function renderTeamChart() {
    const ctx = document.getElementById('teamChart').getContext('2d');
    if (teamChartInstance) teamChartInstance.destroy();
    
    const taskKey = currentTeamChartType === 'main' ? 'main_task' : 'detail_task';
    const teams = ['1실1팀', '1실2팀', '1실3팀'];
    
    // Find all unique task types in filtered data
    const allTaskTypes = new Set(filteredRawData.map(item => item[taskKey]));
    const taskTypesArray = Array.from(allTaskTypes).sort();
    
    let xLabels = [];
    let datasets = [];
    
    if (!isCompareMode) {
        // NORMAL MODE: 1 stack per team
        xLabels = teams;
        
        // Sum up task minutes for each team
        datasets = taskTypesArray.map((task, index) => {
            const data = teams.map(team => {
                const teamMinutes = filteredRawData
                    .filter(item => item.team === team && item[taskKey] === task)
                    .reduce((sum, item) => sum + item.minutes, 0);
                return Math.round(teamMinutes / 60); // In Hours
            });
            
            return {
                label: task,
                data: data,
                backgroundColor: chartColors[index % chartColors.length],
                borderColor: chartBorders[index % chartColors.length],
                borderWidth: 1,
                borderRadius: 4
            };
        });
    } else {
        // COMPARISON MODE: 2 stacks per team (Period A vs Period B)
        const startA = document.getElementById('global-date-start').value;
        const endA = document.getElementById('global-date-end').value;
        const startB = document.getElementById('compare-date-start').value;
        const endB = document.getElementById('compare-date-end').value;
        
        // Setup dual labels
        teams.forEach(team => {
            xLabels.push(`${team} (Period A)`);
            xLabels.push(`${team} (Period B)`);
        });
        
        datasets = taskTypesArray.map((task, index) => {
            const data = [];
            teams.forEach(team => {
                // Period A minutes
                const minutesA = dashboardData.raw_data
                    .filter(item => item.team === team && item[taskKey] === task && item.date >= startA && item.date <= endA)
                    .reduce((sum, item) => sum + item.minutes, 0);
                data.push(Math.round(minutesA / 60));
                
                // Period B minutes
                const minutesB = dashboardData.raw_data
                    .filter(item => item.team === team && item[taskKey] === task && item.date >= startB && item.date <= endB)
                    .reduce((sum, item) => sum + item.minutes, 0);
                data.push(Math.round(minutesB / 60));
            });
            
            return {
                label: task,
                data: data,
                backgroundColor: chartColors[index % chartColors.length],
                borderColor: chartBorders[index % chartColors.length],
                borderWidth: 1,
                borderRadius: 4
            };
        });
    }
    
    teamChartInstance = new Chart(ctx, {
        type: 'bar',
        data: { labels: xLabels, datasets: datasets },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: { color: '#9ca3af', font: { family: 'Noto Sans KR', size: 11 }, boxWidth: 12 }
                },
                tooltip: {
                    backgroundColor: 'rgba(15, 23, 42, 0.95)',
                    titleColor: '#fff',
                    bodyColor: '#e2e8f0',
                    borderWidth: 1,
                    borderColor: 'rgba(255, 255, 255, 0.1)',
                    padding: 12,
                    callbacks: {
                        label: function(context) {
                            const label = context.dataset.label || '';
                            const value = context.parsed.y || 0;
                            
                            // Find total hours for this specific bar to compute percentage
                            const dataIndex = context.dataIndex;
                            let barTotal = 0;
                            context.chart.data.datasets.forEach(ds => {
                                barTotal += ds.data[dataIndex] || 0;
                            });
                            
                            const ratio = barTotal > 0 ? ((value / barTotal) * 100).toFixed(1) : 0;
                            return ` ${label}: ${value.toLocaleString()} 시간 (${ratio}%)`;
                        },
                        footer: function(tooltipItems) {
                            let total = 0;
                            tooltipItems.forEach(item => {
                                total += item.parsed.y;
                            });
                            return `총합: ${total.toLocaleString()} 시간`;
                        }
                    }
                }
            },
            scales: {
                x: {
                    stacked: true,
                    grid: { display: false },
                    ticks: { color: '#9ca3af', font: { family: 'Noto Sans KR', weight: 'bold' } }
                },
                y: {
                    stacked: true,
                    grid: { color: 'rgba(255, 255, 255, 0.05)' },
                    ticks: { color: '#9ca3af' },
                    title: { display: true, text: '업무 시간 합계 (H)', color: '#6b7280' }
                }
            }
        }
    });
}

window.switchTeamChart = function(type) {
    currentTeamChartType = type;
    document.getElementById('btn-team-chart-main').classList.toggle('active', type === 'main');
    document.getElementById('btn-team-chart-detail').classList.toggle('active', type === 'detail');
    renderTeamChart();
};

// ----------------- CHART 2: RANK COMPARISON (WITH PERIOD CONTRAST) ----------------- //

function renderRankChart() {
    const ctx = document.getElementById('rankChart').getContext('2d');
    if (rankChartInstance) rankChartInstance.destroy();
    
    const taskKey = currentRankChartType === 'main' ? 'main_task' : 'detail_task';
    const ranks = ['팀장', '선임', '대리', '사원'];
    
    const allTaskTypes = new Set(filteredRawData.map(item => item[taskKey]));
    const taskTypesArray = Array.from(allTaskTypes).sort();
    
    let xLabels = [];
    let datasets = [];
    
    if (!isCompareMode) {
        xLabels = ranks;
        datasets = taskTypesArray.map((task, index) => {
            const data = ranks.map(rank => {
                const rankMinutes = filteredRawData
                    .filter(item => item.rank === rank && item[taskKey] === task)
                    .reduce((sum, item) => sum + item.minutes, 0);
                return Math.round(rankMinutes / 60);
            });
            
            return {
                label: task,
                data: data,
                backgroundColor: chartColors[(index + 4) % chartColors.length],
                borderColor: chartBorders[(index + 4) % chartColors.length],
                borderWidth: 1,
                borderRadius: 4
            };
        });
    } else {
        const startA = document.getElementById('global-date-start').value;
        const endA = document.getElementById('global-date-end').value;
        const startB = document.getElementById('compare-date-start').value;
        const endB = document.getElementById('compare-date-end').value;
        
        ranks.forEach(rank => {
            xLabels.push(`${rank} (Period A)`);
            xLabels.push(`${rank} (Period B)`);
        });
        
        datasets = taskTypesArray.map((task, index) => {
            const data = [];
            ranks.forEach(rank => {
                const minutesA = dashboardData.raw_data
                    .filter(item => item.rank === rank && item[taskKey] === task && item.date >= startA && item.date <= endA)
                    .reduce((sum, item) => sum + item.minutes, 0);
                data.push(Math.round(minutesA / 60));
                
                const minutesB = dashboardData.raw_data
                    .filter(item => item.rank === rank && item[taskKey] === task && item.date >= startB && item.date <= endB)
                    .reduce((sum, item) => sum + item.minutes, 0);
                data.push(Math.round(minutesB / 60));
            });
            
            return {
                label: task,
                data: data,
                backgroundColor: chartColors[(index + 4) % chartColors.length],
                borderColor: chartBorders[(index + 4) % chartColors.length],
                borderWidth: 1,
                borderRadius: 4
            };
        });
    }
    
    rankChartInstance = new Chart(ctx, {
        type: 'bar',
        data: { labels: xLabels, datasets: datasets },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: { color: '#9ca3af', font: { family: 'Noto Sans KR', size: 11 }, boxWidth: 12 }
                },
                tooltip: {
                    backgroundColor: 'rgba(15, 23, 42, 0.95)',
                    titleColor: '#fff',
                    bodyColor: '#e2e8f0',
                    borderWidth: 1,
                    borderColor: 'rgba(255, 255, 255, 0.1)',
                    padding: 12,
                    callbacks: {
                        label: function(context) {
                            const label = context.dataset.label || '';
                            const value = context.parsed.y || 0;
                            
                            const dataIndex = context.dataIndex;
                            let barTotal = 0;
                            context.chart.data.datasets.forEach(ds => {
                                barTotal += ds.data[dataIndex] || 0;
                            });
                            
                            const ratio = barTotal > 0 ? ((value / barTotal) * 100).toFixed(1) : 0;
                            return ` ${label}: ${value.toLocaleString()} 시간 (${ratio}%)`;
                        },
                        footer: function(tooltipItems) {
                            let total = 0;
                            tooltipItems.forEach(item => {
                                total += item.parsed.y;
                            });
                            return `총합: ${total.toLocaleString()} 시간`;
                        }
                    }
                }
            },
            scales: {
                x: {
                    stacked: true,
                    grid: { display: false },
                    ticks: { color: '#9ca3af', font: { family: 'Noto Sans KR', weight: 'bold' } }
                },
                y: {
                    stacked: true,
                    grid: { color: 'rgba(255, 255, 255, 0.05)' },
                    ticks: { color: '#9ca3af' },
                    title: { display: true, text: '업무 시간 합계 (H)', color: '#6b7280' }
                }
            }
        }
    });
}

window.switchRankChart = function(type) {
    currentRankChartType = type;
    document.getElementById('btn-rank-chart-main').classList.toggle('active', type === 'main');
    document.getElementById('btn-rank-chart-detail').classList.toggle('active', type === 'detail');
    renderRankChart();
};

// ----------------- TEAM DRILLDOWN & DYNAMIC FEEDBACK ENGINE ----------------- //

window.switchDrilldownTeam = function(teamName) {
    selectedDrilldownTeam = teamName;
    
    // Toggle tab styles
    const tabs = document.querySelectorAll('.team-select-tabs .tab-btn');
    tabs.forEach(tab => {
        tab.classList.toggle('active', tab.innerText.includes(teamName.replace('1실', '').replace('팀', '')));
    });
    
    renderTeamDrilldown();
};

function renderTeamDrilldown() {
    if (!dashboardData) return;
    
    const teamData = filteredRawData.filter(item => item.team === selectedDrilldownTeam);
    const employees = Array.from(new Set(teamData.map(item => item.name)));
    
    // Sort employees: 팀장 > 대리 > 선임 > 사원, then alphabetically
    const rankPriority = { '팀장': 1, '대리': 2, '선임': 3, '사원': 4 };
    employees.sort((a, b) => {
        const empRecA = teamData.find(item => item.name === a);
        const empRecB = teamData.find(item => item.name === b);
        const rankA = empRecA ? empRecA.rank : '사원';
        const rankB = empRecB ? empRecB.rank : '사원';
        
        const priorityA = rankPriority[rankA] || 99;
        const priorityB = rankPriority[rankB] || 99;
        
        if (priorityA !== priorityB) {
            return priorityA - priorityB;
        }
        return a.localeCompare(b, 'ko');
    });
    
    // 1. Render Horizontal Stacked Bar Chart for Employee Contribution by Task Type
    const ctx = document.getElementById('teamDetailChart').getContext('2d');
    if (teamDetailChartInstance) teamDetailChartInstance.destroy();
    
    // Find all unique main tasks in teamData to assign datasets
    const mainTasks = Array.from(new Set(teamData.map(item => item.main_task))).sort();
    
    const datasets = mainTasks.map((task, index) => {
        const data = employees.map(emp => {
            const mins = teamData
                .filter(item => item.name === emp && item.main_task === task)
                .reduce((sum, item) => sum + item.minutes, 0);
            return Math.round(mins / 60);
        });
        
        return {
            label: task,
            data: data,
            backgroundColor: chartColors[index % chartColors.length],
            borderColor: chartBorders[index % chartColors.length],
            borderWidth: 1,
            borderRadius: 4
        };
    });
    
    teamDetailChartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: employees,
            datasets: datasets
        },
        options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: {
                        color: '#9ca3af',
                        font: { family: 'Noto Sans KR', size: 10 },
                        boxWidth: 10,
                        padding: 8
                    }
                },
                tooltip: {
                    backgroundColor: 'rgba(15, 23, 42, 0.95)',
                    titleColor: '#fff',
                    bodyColor: '#e2e8f0',
                    borderWidth: 1,
                    borderColor: 'rgba(255, 255, 255, 0.1)',
                    padding: 10,
                    callbacks: {
                        label: function(context) {
                            const label = context.dataset.label || '';
                            const value = context.parsed.x || 0;
                            
                            // Find total hours for this employee
                            let empTotal = 0;
                            context.chart.data.datasets.forEach(ds => {
                                empTotal += ds.data[context.dataIndex] || 0;
                            });
                            
                            const ratio = empTotal > 0 ? ((value / empTotal) * 100).toFixed(1) : 0;
                            return ` ${label}: ${value.toLocaleString()} 시간 (${ratio}%)`;
                        }
                    }
                }
            },
            scales: {
                x: {
                    stacked: true,
                    grid: { color: 'rgba(255, 255, 255, 0.05)' },
                    ticks: { color: '#9ca3af' },
                    title: { display: true, text: '업무 시간 (H)', color: '#6b7280' }
                },
                y: {
                    stacked: true,
                    grid: { display: false },
                    ticks: { color: '#9ca3af', font: { weight: 'bold' } }
                }
            }
        }
    });
    
    // 2. Generate and Render Feedback Cards
    const feedbackList = document.getElementById('team-feedback-list');
    feedbackList.innerHTML = '';
    
    if (employees.length === 0) {
        feedbackList.innerHTML = `<div style="text-align:center; color:var(--text-muted); padding:30px;">조회 기간 내 팀의 근무 데이터가 없습니다.</div>`;
        return;
    }
    
    employees.forEach(emp => {
        const empRecords = teamData.filter(item => item.name === emp);
        const totalMins = empRecords.reduce((sum, item) => sum + item.minutes, 0);
        if (totalMins === 0) return;
        
        const rank = empRecords[0].rank;
        const overtimeMins = empRecords.filter(item => item.type === '연장').reduce((sum, item) => sum + item.minutes, 0);
        const overtimeRatio = (overtimeMins / totalMins) * 100;
        
        // Calculate main task ratios
        const taskGroups = {};
        empRecords.forEach(r => {
            taskGroups[r.main_task] = (taskGroups[r.main_task] || 0) + r.minutes;
        });
        
        const existingRatio = ((taskGroups['기존 광고주'] || 0) / totalMins) * 100;
        const managementRatio = ((taskGroups['조직 및 성과관리'] || 0) / totalMins) * 100;
        const educationRatio = ((taskGroups['교육'] || 0) / totalMins) * 100;
        
        // Feedback Engine Decision Rules
        let status = 'normal';
        let statusText = '정상';
        let comment = '';
        
        if (overtimeRatio >= 15) {
            status = 'danger';
            statusText = '번아웃 경고';
            comment = `조회 기간 중 연장 근무 비중이 <strong>${overtimeRatio.toFixed(1)}%</strong>로 매우 높습니다. 일시적 과부하 여부를 점검하고, 업무량 일부를 타 부서원에게 이관하여 조율할 것을 적극 권장합니다.`;
        } else if (rank === '팀장' && managementRatio < 20) {
            status = 'adjust';
            statusText = '역할 조정 권고';
            comment = `팀장 직급임에도 조직 및 성과관리 업무 리소스가 <strong>${managementRatio.toFixed(1)}%</strong>로 다소 낮습니다. 실무(기존 광고주 운영 ${existingRatio.toFixed(1)}%) 부담이 크므로, 선임급 팀원에게 핵심 실무 권한을 위임할 필요가 있습니다.`;
        } else if (rank === '팀장' && existingRatio >= 75) {
            status = 'adjust';
            statusText = '실무 편중 주의';
            comment = `팀 관리보다 광고주 실무에 리소스의 <strong>${existingRatio.toFixed(1)}%</strong> 이상이 집중되어 있습니다. 관리자 고유의 전략 수립 및 네트워킹 시간을 확보하기 위한 R&R 조정이 권장됩니다.`;
        } else if (rank === '사원' && existingRatio >= 85) {
            status = 'adjust';
            statusText = '단순 운영 과다';
            comment = `단순 광고 운영 및 리포트 작성 비중이 <strong>${existingRatio.toFixed(1)}%</strong>로 과도하게 치중되어 있습니다. 개인의 역량 배양을 위해 매체 기획서 작성 및 데이터 분석 기획 업무의 비중을 점진적으로 높여 주는 것이 좋습니다.`;
        } else if (rank === '사원' && educationRatio >= 12) {
            status = 'success';
            statusText = '성장세 우수';
            comment = `교육 이수 및 내부 워크숍 참여 시간이 <strong>${educationRatio.toFixed(1)}%</strong>에 달해 성장 속도가 빠릅니다. 학습한 매체 지식을 실무 캠페인 세팅에 조기 투입할 수 있도록 서포트가 효과적일 것입니다.`;
        } else {
            status = 'normal';
            statusText = '정상 운영';
            // Custom normal feedback
            let primaryTask = '';
            let maxMins = 0;
            Object.keys(taskGroups).forEach(k => {
                if (taskGroups[k] > maxMins) {
                    maxMins = taskGroups[k];
                    primaryTask = k;
                }
            });
            comment = `<strong>${primaryTask}</strong> 업무를 중심으로 균형 잡힌 워크로드를 소화하고 있으며, 직급 템플릿에 맞추어 안정적으로 리소스를 사용 중인 것으로 분석됩니다.`;
        }
        
        // Add card to feedback list
        const card = document.createElement('div');
        card.className = `feedback-item-card ${status === 'danger' ? 'warning' : status === 'adjust' ? 'alert' : 'success'}`;
        card.innerHTML = `
            <div class="feedback-card-header">
                <span class="feedback-emp-info">${emp}<span class="rank-lbl">${rank}</span></span>
                <span class="feedback-status-badge ${status}">${statusText}</span>
            </div>
            <div class="feedback-text-content">${comment}</div>
        `;
        feedbackList.appendChild(card);
    });
}

// ----------------- EMPLOYEE TREND ANALYSIS & TREND LINE CHART ----------------- //

window.handleEmployeeChange = function() {
    selectedEmployee = document.getElementById('employee-select').value;
    renderEmployeeTrend();
};

function renderEmployeeTrend() {
    if (!dashboardData || !selectedEmployee) return;
    
    // Get filtered raw records for chosen employee within the selected global range
    const startVal = document.getElementById('global-date-start').value;
    const endVal = document.getElementById('global-date-end').value;
    
    const empRecords = dashboardData.raw_data.filter(item => 
        item.name === selectedEmployee && 
        item.date >= startVal && 
        item.date <= endVal
    );
    
    // Summarize card indicators for the employee
    const totalMins = empRecords.reduce((sum, item) => sum + item.minutes, 0);
    const overtimeMins = empRecords.filter(item => item.type === '연장').reduce((sum, item) => sum + item.minutes, 0);
    
    document.getElementById('emp-stat-total').innerText = `${Math.round(totalMins / 60)} H`;
    document.getElementById('emp-stat-overtime').innerText = `${Math.round(overtimeMins / 60)} H`;
    
    // Find primary detail task
    const details = {};
    empRecords.forEach(r => { details[r.detail_task] = (details[r.detail_task] || 0) + r.minutes; });
    let primary = '기록 없음';
    let maxVal = 0;
    Object.keys(details).forEach(k => {
        if (details[k] > maxVal) {
            maxVal = details[k];
            primary = k;
        }
    });
    document.getElementById('emp-stat-primary').innerText = primary;
    document.getElementById('employee-chart-title').innerText = `📊 ${selectedEmployee} 사원 일자별 업무 추이`;
    
    // Set up Line Chart: cumulative task minutes per date
    const ctx = document.getElementById('employeeTrendChart').getContext('2d');
    if (employeeTrendChartInstance) employeeTrendChartInstance.destroy();
    
    // Unique list of dates in sorted order within active period
    const activeDates = Array.from(new Set(filteredRawData.map(item => item.date))).sort();
    
    // Categorize by Main Task
    const mainTasks = Array.from(new Set(empRecords.map(item => item.main_task))).sort();
    
    const datasets = mainTasks.map((task, index) => {
        const dataPoints = activeDates.map(date => {
            const dayMins = empRecords
                .filter(item => item.date === date && item.main_task === task)
                .reduce((sum, item) => sum + item.minutes, 0);
            return Math.round(dayMins / 60); // Convert to Hours
        });
        
        return {
            label: task,
            data: dataPoints,
            borderColor: chartColors[index % chartColors.length],
            backgroundColor: chartColors[index % chartColors.length].replace('0.85', '0.1'),
            fill: false,
            borderWidth: 2,
            tension: 0.25,
            pointRadius: 3
        };
    });
    
    employeeTrendChartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels: activeDates.map(d => d.substring(5)), // MM-DD format
            datasets: datasets
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { position: 'bottom', labels: { color: '#9ca3af', font: { family: 'Noto Sans KR', size: 11 } } }
            },
            scales: {
                x: {
                    grid: { color: 'rgba(255, 255, 255, 0.03)' },
                    ticks: { color: '#9ca3af' }
                },
                y: {
                    grid: { color: 'rgba(255, 255, 255, 0.05)' },
                    ticks: { color: '#9ca3af' },
                    title: { display: true, text: '업무 시간 (H)', color: '#6b7280' }
                }
            }
        }
    });
    
    // Dynamic Narrative Report Generator
    const textInsight = document.getElementById('employee-insights-text');
    if (empRecords.length === 0) {
        textInsight.innerHTML = `선택한 기간(${startVal} ~ ${endVal}) 동안 ${selectedEmployee} 사원의 근무 데이터가 식별되지 않습니다.`;
        return;
    }
    
    // Split dates into first half and second half to detect trends
    const midIndex = Math.floor(activeDates.length / 2);
    const firstHalfDates = activeDates.slice(0, midIndex);
    const secondHalfDates = activeDates.slice(midIndex);
    
    const firstHalfMins = empRecords.filter(r => firstHalfDates.includes(r.date)).reduce((sum, r) => sum + r.minutes, 0);
    const secondHalfMins = empRecords.filter(r => secondHalfDates.includes(r.date)).reduce((sum, r) => sum + r.minutes, 0);
    
    // Task groups for halves
    const firstHalfTasks = {};
    const secondHalfTasks = {};
    
    empRecords.forEach(r => {
        if (firstHalfDates.includes(r.date)) {
            firstHalfTasks[r.main_task] = (firstHalfTasks[r.main_task] || 0) + r.minutes;
        } else if (secondHalfDates.includes(r.date)) {
            secondHalfTasks[r.main_task] = (secondHalfTasks[r.main_task] || 0) + r.minutes;
        }
    });
    
    // Identify primary task shift
    let primaryA = '없음';
    let primaryB = '없음';
    let maxA = 0, maxB = 0;
    
    Object.keys(firstHalfTasks).forEach(k => {
        if (firstHalfTasks[k] > maxA) { maxA = firstHalfTasks[k]; primaryA = k; }
    });
    Object.keys(secondHalfTasks).forEach(k => {
        if (secondHalfTasks[k] > maxB) { maxB = secondHalfTasks[k]; primaryB = k; }
    });
    
    let trendText = '';
    const hoursA = Math.round(firstHalfMins / 60);
    const hoursB = Math.round(secondHalfMins / 60);
    
    if (primaryA !== primaryB && primaryA !== '없음' && primaryB !== '없음') {
        trendText = `이 사원은 기간 전반기에 주로 <strong>'${primaryA}'</strong> 업무(전체 리소스 중 ${Math.round((maxA/firstHalfMins)*100)}%)를 수행했으나, 후반기로 가면서 <strong>'${primaryB}'</strong> 업무(후반기 리소스 중 ${Math.round((maxB/secondHalfMins)*100)}%)로 투입 성격이 변화하고 있습니다. 이는 주력 캠페인의 변동이나 제안 및 교육 등 내부 역할 변화가 반영된 것으로 풀이됩니다.`;
    } else if (hoursB > hoursA * 1.3 && hoursA > 0) {
        trendText = `조회 기간 전반기(평균 ${Math.round(hoursA/firstHalfDates.length)}H/일) 대비 후반기(평균 ${Math.round(hoursB/secondHalfDates.length)}H/일)에 일평균 업무 집중도가 **약 ${Math.round(((hoursB/secondHalfDates.length)/(hoursA/firstHalfDates.length) - 1)*100)}%** 증가했습니다. 후반기에 진행 중인 캠페인 세팅이나 제안 마감일이 몰려 업무량이 급증한 흐름을 보여줍니다.`;
    } else if (hoursA > hoursB * 1.3 && hoursB > 0) {
        trendText = `조회 기간 초반에 업무 집중 현상이 두드러졌으며, 전반기(평균 ${Math.round(hoursA/firstHalfDates.length)}H/일)에 집중적으로 기존 업무를 매듭지은 후 후반기(평균 ${Math.round(hoursB/secondHalfDates.length)}H/일)에는 상대적으로 안정적인 로드로 관리 업무 및 보완 학습을 병행하고 있습니다.`;
    } else {
        trendText = `해당 기간 내내 하루 평균 <strong>${Math.round(totalMins / 60 / activeDates.length)} 시간</strong>씩 일관된 밀도로 업무에 투입하고 있으며, 돌발적인 업무 쏠림 현상 없이 균일하게 <strong>'${primary}'</strong> 업무에 주력하고 있습니다.`;
    }
    
    // Format full narrative block
    textInsight.innerHTML = `
        <p><strong>${selectedEmployee}</strong> 사원의 업무 트렌드를 정량 분석한 결과입니다.</p>
        <p style="margin-top:10px;">${trendText}</p>
        <p style="margin-top:10px;">이 기간 동안 연장 업무 총 <strong>${Math.round(overtimeMins/60)} 시간</strong>을 등록하여 피로도를 관리 중입니다. 
        주요 세부 직무 활동은 <strong>'${primary}'</strong>로 파악되며, 향후 실무 생산성을 향상시키기 위해 직군 가이드를 준용하십시오.</p>
    `;
}

// ----------------- DOCKED CHATBOT AGENT CONTROLLERS ----------------- //

window.toggleChatbot = function() {
    isChatbotOpen = !isChatbotOpen;
    const chatbotEl = document.getElementById('chatbot-sidebar-el');
    const containerEl = document.getElementById('app-container-el');
    
    if (isChatbotOpen) {
        chatbotEl.classList.add('show');
        containerEl.classList.add('chatbot-active');
    } else {
        chatbotEl.classList.remove('show');
        containerEl.classList.remove('chatbot-active');
    }
    
    // Recalculate/resize chart canvases after docking animation finishes (300ms)
    setTimeout(() => {
        if (teamChartInstance) teamChartInstance.resize();
        if (rankChartInstance) rankChartInstance.resize();
        if (teamDetailChartInstance) teamDetailChartInstance.resize();
        if (employeeTrendChartInstance) employeeTrendChartInstance.resize();
    }, 320);
};

// Render initial greeting bubble
function renderChatbotWelcome() {
    const container = document.getElementById('chat-messages-container');
    container.innerHTML = '';
    
    const key = localStorage.getItem('gemini_api_key');
    let welcomeText = `안녕하세요! 👋 광고사업3본부 1실의 26년 7월 업무 데이터를 밀도 있게 학습한 <strong>AI 대시보드 에이전트</strong>입니다.`;
    
    if (!key) {
        welcomeText += `<br><br><span style="color:#f59e0b;">⚠️ 아직 <strong>Gemini API Key가 등록되지 않았습니다.</strong> 좌측 메뉴 하단의 입력창에 API Key를 넣고 질문을 보내 주시면 실시간으로 답변해 드립니다!</span>`;
    } else {
        welcomeText += `<br><br>API Key가 연동되어 있어 바로 자유로운 자연어 질문이 가능합니다.<br>
            <br>💡 <strong>추천 질문:</strong>
            <ul>
                <li>"광고주 미팅 비중이 가장 높은 사원은 누구야?"</li>
                <li>"1실 3팀원들의 직급과 각각의 주요 업무는?"</li>
                <li>"대리급들이 가장 오랜 시간 수행하는 세부 업무 3개 알려줘"</li>
            </ul>`;
    }
    
    appendMessageBubble('bot', welcomeText);
}

// Append bubble helper
function appendMessageBubble(role, text) {
    const container = document.getElementById('chat-messages-container');
    
    const wrapper = document.createElement('div');
    wrapper.className = `chat-bubble-wrapper ${role}`;
    
    const meta = document.createElement('span');
    meta.className = 'chat-meta';
    meta.innerText = role === 'user' ? '나 (User)' : 'Gemini Agent';
    
    const bubble = document.createElement('div');
    bubble.className = 'chat-bubble';
    
    // Convert basic markdown tags
    bubble.innerHTML = parseMarkdown(text);
    
    wrapper.appendChild(meta);
    wrapper.appendChild(bubble);
    container.appendChild(wrapper);
    
    // Auto scroll to bottom
    container.scrollTop = container.scrollHeight;
}

// Typing spinner indicator
function appendTypingIndicator() {
    const container = document.getElementById('chat-messages-container');
    
    const wrapper = document.createElement('div');
    wrapper.className = 'chat-bubble-wrapper bot';
    wrapper.id = 'chat-typing-indicator';
    
    const meta = document.createElement('span');
    meta.className = 'chat-meta';
    meta.innerText = 'Gemini Agent';
    
    const bubble = document.createElement('div');
    bubble.className = 'chat-bubble';
    bubble.innerHTML = `
        <div class="typing-indicator">
            <div class="typing-dot"></div>
            <div class="typing-dot"></div>
            <div class="typing-dot"></div>
        </div>
    `;
    
    wrapper.appendChild(meta);
    wrapper.appendChild(bubble);
    container.appendChild(wrapper);
    container.scrollTop = container.scrollHeight;
}

function removeTypingIndicator() {
    const el = document.getElementById('chat-typing-indicator');
    if (el) el.remove();
}

// Handle Chat input submit
window.handleSendChat = function(event) {
    event.preventDefault();
    
    const input = document.getElementById('chat-input');
    const question = input.value.trim();
    if (!question) return;
    
    // Render user message bubble
    appendMessageBubble('user', question);
    input.value = '';
    
    // Display typing dots
    appendTypingIndicator();
    
    // Validate API Key
    const apiKey = localStorage.getItem('gemini_api_key');
    if (!apiKey) {
        setTimeout(() => {
            removeTypingIndicator();
            appendMessageBubble('bot', `⚠️ 좌측 메뉴 하단에 <strong>Gemini API Key</strong>를 입력해 주셔야 AI 에이전트를 활성화할 수 있습니다. 키를 등록하신 후 다시 질문해 주세요.`);
        }, 800);
        return;
    }
    
    // Build data summary packet from the ORIGINAL whole dataset as requested.
    // 2000 rows of json is about 150KB. Gemini-3.5-Flash context is 1M+ tokens. 150KB is around 40k tokens.
    // So we can safely send the FULL original raw data to get mathematically exact calculations!
    const simplifiedData = dashboardData.raw_data.map(r => ({
        d: r.date,
        t: r.team,
        n: r.name,
        r: r.rank,
        m: r.main_task,
        s: r.detail_task,
        m_qty: r.minutes,
        c: r.client,
        o: r.type // '정규' or '연장'
    }));
    
    const systemPrompt = `당신은 '광고사업3본부 1실'의 사원 업무 현황 대시보드를 서포트하는 AI 비서입니다.
제공된 대시보드 원본 전체 데이터(JSON)를 근거로 사용자의 질문에 정확하고 친절하게 한국어로 대답하십시오.
절대 추측하지 마세요. 수치 연산(예: 비중이 가장 높은 사원, 평균 시간 등)은 제공된 데이터를 직접 성실하게 집계하여 산출해야 합니다.
답변할 때 해당 사원의 부서, 직급 등을 함께 서술하면 더 신뢰성 높은 보고가 됩니다.

⚠️ **답변 가이드라인 (반드시 준수할 것)**:
1. **마크다운 표(Table) 또는 요약 리스트 활용**: 원본 데이터 리스트를 그대로 나열하여 줄글로 출력하지 마십시오. 반드시 질문에서 요구한 핵심 대상자나 수치만을 집계(Group by / Sum)하여 일목요연한 **마크다운 표(Table)**나 깔끔한 **글머리 기호(Bullet points)**로 정돈하여 보여주십시오.
2. **영문 단축 키워드 한글 치환**: 데이터 구조 설명에 명시된 d, t, n, r, m, s, m_qty, c, o 등의 단축 영문 키를 사용자에게 직접 답변 텍스트로 노출하지 마십시오. 각각 '일자', '부서(팀)', '사원명', '직급', '주요 업무', '세부 업무', '업무량(분)', '광고주명', '근무구분' 등의 적절한 한국어 단어로 자연스럽게 번역하여 표현하십시오.
3. **간결하고 깔끔한 마무리**: 데이터 수치 증명을 바탕으로 요약 및 결론 중심의 멘트를 덧붙여 주십시오.

[광고사업3본부 1실 7월 원본 전체 업무 데이터 (JSON)]
- 데이터 구조 설명: d=업무일자, t=팀, n=사원명, r=직급, m=주요업무, s=세부업무, m_qty=업무량(분), c=광고주명, o=근무구분
- 데이터셋:
${JSON.stringify(simplifiedData)}
`;

    // Make API Call - Use gemini-3.5-flash as explicitly requested by user via v1beta endpoint
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent?key=${apiKey}`;
    
    // Append this question to history
    chatHistory.push({ role: 'user', text: question });
    
    // Build context
    // We only inject the large database context into the LATEST user message to save history token slots.
    const contents = chatHistory.slice(-5).map((h, idx, arr) => {
        // If it's the latest user message, attach the database prompt context
        if (idx === arr.length - 1 && h.role === 'user') {
            return {
                role: 'user',
                parts: [{ text: `${systemPrompt}\n\n사용자 최신 질문: ${h.text}` }]
            };
        }
        return {
            role: h.role === 'user' ? 'user' : 'model',
            parts: [{ text: h.text }]
        };
    });
    
    fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            contents: contents,
            generationConfig: {
                temperature: 0.1, // Lower temperature to prevent hallucinating mathematical sums
                maxOutputTokens: 4000
            }
        })
    })
    .then(async res => {
        if (!res.ok) {
            let detail = "";
            try {
                const errJson = await res.json();
                if (errJson.error && errJson.error.message) {
                    detail = `: ${errJson.error.message}`;
                }
            } catch(e) {}
            throw new Error(`HTTP Error Status ${res.status}${detail}`);
        }
        return res.json();
    })
    .then(resJson => {
        removeTypingIndicator();
        
        let reply = "죄송합니다. 답변을 받아오지 못했습니다.";
        if (resJson.candidates && resJson.candidates[0] && resJson.candidates[0].content) {
            reply = resJson.candidates[0].content.parts[0].text;
        }
        
        // Append response to history
        chatHistory.push({ role: 'model', text: reply });
        appendMessageBubble('bot', reply);
    })
    .catch(err => {
        console.error("Gemini API Error:", err);
        removeTypingIndicator();
        appendMessageBubble('bot', `⚠️ API 호출 실패: ${err.message}. API 키가 올바른지, 혹은 인터넷 상태를 확인해 주세요.`);
    });
};

// ----------------- TABLE SEARCH, FILTER, SORT, PAGINATION ----------------- //

function applyTableFilters() {
    const searchVal = document.getElementById('search-input').value.toLowerCase().trim();
    const teamVal = document.getElementById('filter-team').value;
    const rankVal = document.getElementById('filter-rank').value;
    
    // We filter raw_data using date filter + dropdowns + search query
    const startVal = document.getElementById('global-date-start').value;
    const endVal = document.getElementById('global-date-end').value;
    
    filteredRawData = dashboardData.raw_data.filter(item => {
        const matchesDate = item.date >= startVal && item.date <= endVal;
        
        const matchesSearch = !searchVal || 
            item.name.toLowerCase().includes(searchVal) || 
            item.detail_task.toLowerCase().includes(searchVal) ||
            item.client.toLowerCase().includes(searchVal);
            
        const matchesTeam = teamVal === 'all' || item.team === teamVal;
        const matchesRank = rankVal === 'all' || item.rank === rankVal;
        
        return matchesDate && matchesSearch && matchesTeam && matchesRank;
    });
    
    currentPage = 1; // Reset to page 1
    renderTable();
}

window.handleFilterChange = function() {
    applyTableFilters();
};

window.handleSearch = function() {
    applyTableFilters();
};

function renderTable() {
    const tableBody = document.getElementById('table-body');
    tableBody.innerHTML = '';
    
    if (filteredRawData.length === 0) {
        tableBody.innerHTML = `<tr><td colspan="9" style="text-align: center; color: var(--text-muted); padding: 40px;">일치하는 데이터가 없습니다.</td></tr>`;
        document.getElementById('pagination-info').innerText = 'Showing 0 to 0 of 0 entries';
        document.getElementById('current-page-num').innerText = '1';
        return;
    }
    
    // Sort
    filteredRawData.sort((a, b) => {
        let valA = a[currentSort.key];
        let valB = b[currentSort.key];
        
        if (currentSort.key === 'minutes') {
            return currentSort.direction === 'asc' ? valA - valB : valB - valA;
        }
        
        valA = String(valA).toLowerCase();
        valB = String(valB).toLowerCase();
        
        if (valA < valB) return currentSort.direction === 'asc' ? -1 : 1;
        if (valA > valB) return currentSort.direction === 'asc' ? 1 : -1;
        return 0;
    });
    
    // Slicing
    const startIndex = (currentPage - 1) * itemsPerPage;
    const endIndex = Math.min(startIndex + itemsPerPage, filteredRawData.length);
    const paginatedItems = filteredRawData.slice(startIndex, endIndex);
    
    paginatedItems.forEach(row => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${row.date}</td>
            <td>${row.team}</td>
            <td>${row.name}</td>
            <td>${row.rank}</td>
            <td><span class="badge main-task">${row.main_task}</span></td>
            <td>${row.detail_task}</td>
            <td>${row.minutes.toLocaleString()} 분</td>
            <td>${row.client}</td>
            <td><span class="badge ${row.type === '연장' ? 'overtime' : 'regular'}">${row.type}</span></td>
        `;
        tableBody.appendChild(tr);
    });
    
    document.getElementById('pagination-info').innerText = `Showing ${startIndex + 1} to ${endIndex} of ${filteredRawData.length} entries`;
    document.getElementById('current-page-num').innerText = currentPage;
    lucide.createIcons();
}

window.sortRawData = function(key) {
    if (currentSort.key === key) {
        currentSort.direction = currentSort.direction === 'asc' ? 'desc' : 'asc';
    } else {
        currentSort.key = key;
        currentSort.direction = 'asc';
    }
    updateSortIcons();
    renderTable();
};

function updateSortIcons() {
    const headers = document.querySelectorAll('#raw-data-table th');
    const keys = ['date', 'team', 'name', 'rank', 'main_task', 'detail_task', 'minutes', 'client', 'campaign_type'];
    
    headers.forEach((th, idx) => {
        const key = keys[idx];
        const icon = th.querySelector('.sort-icon');
        if (!icon) return;
        
        if (currentSort.key === key) {
            icon.setAttribute('data-lucide', currentSort.direction === 'asc' ? 'chevron-up' : 'chevron-down');
        } else {
            icon.setAttribute('data-lucide', 'chevrons-up-down');
        }
    });
    lucide.createIcons();
}

window.prevPage = function() {
    if (currentPage > 1) {
        currentPage--;
        renderTable();
    }
};

window.nextPage = function() {
    const maxPage = Math.ceil(filteredRawData.length / itemsPerPage);
    if (currentPage < maxPage) {
        currentPage++;
        renderTable();
    }
};

// General close panel function
window.togglePanel = function(type) {
    const panel = document.getElementById(`panel-analyze-${type}`);
    if (panel) {
        panel.classList.toggle('show');
    }
};
