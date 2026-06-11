// App Logic - Online Monks Health Record System (Wat Wang Hin)

let GOOGLE_SCRIPT_URL = localStorage.getItem('google_script_url');
if (GOOGLE_SCRIPT_URL === "https://script.google.com/macros/s/AKfycbzAffhpMK6K2rAVvP7J13UcdRKWjZr44PYmoBTCVZnIWt31EJdF1JtcfFjbFLGap4uLOA/exec" ||
    GOOGLE_SCRIPT_URL === "https://script.google.com/macros/s/AKfycbw3OVrEe0nSt2ZcFIlAPBan2ITL1VApCWc5EtBRX0sUb5yhvRKhoWWvygS9N02z89aN/exec" ||
    GOOGLE_SCRIPT_URL === "https://script.google.com/macros/s/AKfycbxsmoEIF1EwUFYlqDkluEx_p0ql0-h2hivfXLG5lIi3GSgT2BcqbEPqg2_zZekYASaM4Q/exec") {
    localStorage.removeItem('google_script_url');
    GOOGLE_SCRIPT_URL = "";
}
if (!GOOGLE_SCRIPT_URL) {
    GOOGLE_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbxsmoElF1EwUFYlqDkIuEx_p0ql0-h2hivfXLG5IIi3GSgT2BcqbEPqg2_zZekYASaM4Q/exec";
}
let dbData = null;
let currentTab = 'dashboard';
let trendChart = null;
let activeModalMonkId = null;
let formTempImages = [];

// Lightbox Zoom & Drag State
let zoomLevel = 1.0;
let isDragging = false;
let startX = 0, startY = 0;
let translateX = 0, translateY = 0;

// On Page Load
document.addEventListener('DOMContentLoaded', () => {
    // Initial UI Elements Initialization
    lucide.createIcons();
    checkLoginState();
    loadDatabase();
    
    // Configure Lightbox Close on outside click
    const lightbox = document.getElementById('lightbox-overlay');
    lightbox.addEventListener('click', (e) => {
        if (e.target === lightbox || e.target.id === 'lightbox-img-wrapper') {
            closeLightbox();
        }
    });

    // Configure Profile Modal Close on outside click
    const profileModal = document.getElementById('profile-modal-overlay');
    profileModal.addEventListener('click', (e) => {
        if (e.target === profileModal) {
            closeProfileModal();
        }
    });

    // Configure Delete Confirmation Modal Close on outside click
    const deleteModal = document.getElementById('delete-confirm-overlay');
    if (deleteModal) {
        deleteModal.addEventListener('click', (e) => {
            if (e.target === deleteModal) {
                closeDeleteConfirmModal();
            }
        });
    }

    // Close sidebar when clicking outside on mobile
    document.addEventListener('click', (e) => {
        const sidebar = document.querySelector('.sidebar');
        const toggleBtn = document.querySelector('.menu-toggle-btn');
        if (sidebar && sidebar.classList.contains('active')) {
            if (!sidebar.contains(e.target) && (!toggleBtn || !toggleBtn.contains(e.target))) {
                sidebar.classList.remove('active');
            }
        }
    });
});

// Load Database from Google Drive (Cloud) or local data.json
async function loadDatabase() {
    if (GOOGLE_SCRIPT_URL) {
        try {
            // โหลดข้อมูลผ่าน Google Apps Script Web App (ใส่ timestamp เพื่อเลี่ยง cache)
            const url = `${GOOGLE_SCRIPT_URL}?t=${new Date().getTime()}`;
            const response = await fetch(url);
            if (!response.ok) throw new Error('Cannot load data from Google Drive Web App');
            dbData = await response.json();
            
            if (dbData && dbData.monks) {
                showToast('เชื่อมต่อและโหลดข้อมูลจาก Google Drive สำเร็จ', 'success');
                initializeApplication();
                updateSettingsUI();
                return;
            } else {
                throw new Error('Invalid database format');
            }
        } catch (error) {
            console.error('Error loading database from Google Script:', error);
            showToast('เชื่อมต่อ Google Drive ล้มเหลว! กำลังโหลดจากข้อมูลในคอมพิวเตอร์...', 'error');
        }
    }

    try {
        const response = await fetch('data.json');
        if (!response.ok) throw new Error('Cannot load data.json');
        dbData = await response.json();
        showToast('โหลดข้อมูลสำเร็จ (จากคอมพิวเตอร์เครื่องนี้)', 'success');
        initializeApplication();
    } catch (error) {
        console.error('Error loading database:', error);
        showToast('ตรวจพบปัญหาในการเชื่อมต่อข้อมูล! โปรดรันเซิร์ฟเวอร์ หรือใช้โหมด Google Drive (Cloud)', 'error');
        loadFallbackDatabase();
    }
    updateSettingsUI();
}

// Fallback database loading (if opened directly in browser without server)
function loadFallbackDatabase() {
    // แจ้งเตือนกรณีรันไฟล์ html ตรงๆ โดยไม่ได้รันเซิร์ฟเวอร์
    const warningDiv = document.createElement('div');
    warningDiv.style.cssText = "position:fixed; top:20px; left:50%; transform:translateX(-50%); z-index:9999; background:#d32f2f; color:white; padding:15px 30px; border-radius:8px; box-shadow:0 4px 15px rgba(0,0,0,0.3); text-align:center; font-family:'Sarabun', sans-serif;";
    warningDiv.innerHTML = `
        <strong>คำเตือน:</strong> คุณเปิดหน้าเว็บบนเบราว์เซอร์โดยตรงผ่านไฟล์เครื่อง (file://)<br>
        โปรดเชื่อมต่อระบบ Cloud ในหน้า <strong>"เชื่อมต่อ Google Drive (Cloud)"</strong> หรือรันเซิร์ฟเวอร์ใน Terminal ด้วยคำสั่ง <code>python3 server.py</code>
    `;
    document.body.appendChild(warningDiv);
    setTimeout(() => {
        warningDiv.remove();
    }, 10000);
}

// Initialize Application UI with Loaded Data
function initializeApplication() {
    if (!dbData) return;
    
    populateDashboardStats();
    renderCommunityStats();
    populateMonksTable();
    updateDashboardCharts();
    populateFolderSelectOptions();
}

// Tab Switching Logic
function switchTab(tabId) {
    // Remove active class from all tabs and menus
    document.querySelectorAll('.content-panel').forEach(panel => panel.classList.remove('active'));
    document.querySelectorAll('.menu-item').forEach(item => item.classList.remove('active'));
    
    // Add active class to selected tab
    document.getElementById(`panel-${tabId}`).classList.add('active');
    const menuItem = document.getElementById(`menu-${tabId}`);
    if (menuItem) menuItem.classList.add('active');
    
    // Update Subtitles & Headers
    const pageTitle = document.getElementById('current-page-title');
    const pageSubtitle = document.getElementById('current-page-subtitle');
    
    currentTab = tabId;
    
    if (tabId === 'dashboard') {
        pageTitle.innerText = 'ภาพรวมระบบ (Dashboard)';
        pageSubtitle.innerText = 'สถิติและแนวโน้มสุขภาพพระภิกษุสงฆ์ย้อนหลัง ปี 2567 - 2569';
        updateDashboardCharts();
    } else if (tabId === 'registry') {
        pageTitle.innerText = 'ทะเบียนประวัติสุขภาพพระภิกษุสงฆ์';
        pageSubtitle.innerText = 'ค้นหา ตรวจสอบข้อมูล และส่งออกข้อมูลประวัติการตรวจสุขภาพย้อนหลัง';
        populateMonksTable();
    } else if (tabId === 'add-monk') {
        pageTitle.innerText = 'ลงทะเบียนพระภิกษุสงฆ์และบันทึกประวัติ';
        pageSubtitle.innerText = 'ลงทะเบียนข้อมูลส่วนบุคคล เพิ่มแฟ้มเอกสาร และผลตรวจสุขภาพปีล่าสุด';
    } else if (tabId === 'health-guide') {
        pageTitle.innerText = 'คู่มือสุขภาพและคำแนะนำทางการแพทย์';
        pageSubtitle.innerText = 'ความรู้ โภชนาการ และการออกกำลังกายที่เหมาะสมสำหรับพระภิกษุสงฆ์';
    } else if (tabId === 'settings') {
        pageTitle.innerText = 'ตั้งค่าการเชื่อมต่อ Google Drive (Cloud)';
        pageSubtitle.innerText = 'เชื่อมต่อฐานข้อมูลโดยตรงกับบัญชี cheewabhibaln.wanghin@gmail.com';
        populateAppsScriptCode();
        updateSettingsUI();
    }
    
    // Close sidebar on mobile after switching tabs
    const sidebar = document.querySelector('.sidebar');
    if (sidebar && sidebar.classList.contains('active')) {
        sidebar.classList.remove('active');
    }
    
    lucide.createIcons();
}

// Calculate and Populate Dashboard stats
function populateDashboardStats() {
    const monks = dbData.monks;
    
    // 1. Total Monks
    document.getElementById('stat-total-monks').innerText = monks.length;
    
    // 2. Health Volunteers (พระคิลานุปัฏฐาก)
    // A monk is a volunteer if directory files contain "ใบประกาศพระคิลา" or explicitly marked
    const volunteersCount = monks.filter(m => {
        if (m.folder_name === "6 พระน้อย วชิรญาโณ (เพ็งพันธ์)" || 
            m.folder_name === "9 พระปรัตถกร ฐานวโร (รติเสกสกุล)") {
            return true;
        }
        // Fallback check in scanned docs
        const hasCert = m.images && m.images.some(img => img.type === 'volunteer_certificate');
        return hasCert;
    }).length;
    document.getElementById('stat-total-volunteers').innerText = volunteersCount;
    
    // 3. Obese Cases in latest year 2569
    let obeseCount = 0;
    let alertsCount = 0;
    
    monks.forEach(m => {
        const h69 = m.history['2569'];
        if (h69) {
            // Check Obesity
            if (h69.bmi_interpret && h69.bmi_interpret.includes('อ้วน')) {
                obeseCount++;
            }
            // Check BP/Sugar alerts
            const hasHighBP = h69.bp_interpret === 'สูง';
            const hasHighSugar = h69.sugar_interpret && h69.sugar_interpret.includes('สูง');
            if (hasHighBP || hasHighSugar) {
                alertsCount++;
            }
        }
    });
    
    document.getElementById('stat-total-obese').innerText = obeseCount;
    document.getElementById('stat-total-alerts').innerText = alertsCount;
}

// Render Public Health Community Stats in sidebar card
function renderCommunityStats() {
    const container = document.getElementById('community-stats-container');
    container.innerHTML = '';
    
    // General Public Health Info
    const general = dbData.public_health.general || [];
    const vulnerable = dbData.public_health.vulnerable || [];
    
    const divHeader1 = document.createElement('h4');
    divHeader1.style.fontSize = '12px';
    divHeader1.style.color = 'var(--text-secondary)';
    divHeader1.style.margin = '10px 0 5px 0';
    divHeader1.innerText = 'อัตราการเกิดโรคในชุมชน (ตำบลพลายชุมพล)';
    container.appendChild(divHeader1);

    general.slice(0, 3).forEach(item => {
        const itemDiv = document.createElement('div');
        itemDiv.className = 'community-item';
        itemDiv.innerHTML = `
            <div style="flex-grow:1;">
                <div style="display:flex; justify-content:space-between; align-items:center;">
                    <span class="community-label">${item.item}</span>
                    <span class="community-value">${item.percentage}%</span>
                </div>
                <div class="progress-bar-container">
                    <div class="progress-bar-fill" style="width: ${item.percentage}%"></div>
                </div>
            </div>
        `;
        container.appendChild(itemDiv);
    });

    const divHeader2 = document.createElement('h4');
    divHeader2.style.fontSize = '12px';
    divHeader2.style.color = 'var(--text-secondary)';
    divHeader2.style.margin = '15px 0 5px 0';
    divHeader2.innerText = 'กลุ่มเปราะบางทางสุขภาพในชุมชน';
    container.appendChild(divHeader2);
    
    vulnerable.slice(0, 2).forEach(item => {
        const itemDiv = document.createElement('div');
        itemDiv.className = 'community-item community-item-dark';
        itemDiv.innerHTML = `
            <div style="flex-grow:1;">
                <div style="display:flex; justify-content:space-between; align-items:center;">
                    <span class="community-label">${item.item}</span>
                    <span class="community-value">${item.count} คน</span>
                </div>
                <div class="progress-bar-container">
                    <div class="progress-bar-fill" style="width: ${item.percentage * 10}%"></div>
                </div>
            </div>
        `;
        container.appendChild(itemDiv);
    });
}

// Generate Dashboard Trend Charts
function updateDashboardCharts() {
    const canvas = document.getElementById('dashboardTrendChart');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    
    const selector = document.getElementById('chart-selector').value;
    const monks = dbData.monks;
    
    // Gather year data
    const years = ['2567', '2568', '2569'];
    
    // Initialize stats per year
    let chartData = {
        labels: years,
        datasets: []
    };
    
    if (trendChart) {
        trendChart.destroy();
    }
    
    if (selector === 'bmi') {
        // Obese percentage over years
        let obesePercent = [];
        let overweightPercent = [];
        let normalPercent = [];
        
        years.forEach(year => {
            let totalWithData = 0;
            let obese = 0, overweight = 0, normal = 0;
            
            monks.forEach(m => {
                const h = m.history[year];
                if (h && h.bmi_interpret) {
                    totalWithData++;
                    const interp = h.bmi_interpret;
                    if (interp.includes('อ้วน')) obese++;
                    else if (interp.includes('มากกว่าเกณฑ์') || interp.includes('ท้วม')) overweight++;
                    else if (interp.includes('ปกติ') || interp.includes('สุขภาพดี')) normal++;
                }
            });
            
            if (totalWithData > 0) {
                obesePercent.push(Math.round((obese / totalWithData) * 100));
                overweightPercent.push(Math.round((overweight / totalWithData) * 100));
                normalPercent.push(Math.round((normal / totalWithData) * 100));
            } else {
                obesePercent.push(0);
                overweightPercent.push(0);
                normalPercent.push(0);
            }
        });
        
        chartData.datasets = [
            {
                label: 'ระดับโรคอ้วน (%)',
                data: obesePercent,
                borderColor: '#d32f2f',
                backgroundColor: 'rgba(211, 47, 47, 0.1)',
                tension: 0.3,
                fill: true
            },
            {
                label: 'น้ำหนักเกินเกณฑ์ (%)',
                data: overweightPercent,
                borderColor: '#ed6c02',
                backgroundColor: 'rgba(237, 108, 2, 0.1)',
                tension: 0.3,
                fill: true
            },
            {
                label: 'สุขภาพดี/ปกติ (%)',
                data: normalPercent,
                borderColor: '#2e7d32',
                backgroundColor: 'rgba(46, 125, 50, 0.1)',
                tension: 0.3,
                fill: true
            }
        ];
    } else if (selector === 'bp') {
        // High Blood Pressure percentages
        let highBPPercent = [];
        let normalBPPercent = [];
        
        years.forEach(year => {
            let totalWithData = 0;
            let high = 0, normal = 0;
            
            monks.forEach(m => {
                const h = m.history[year];
                if (h && h.bp) {
                    totalWithData++;
                    if (h.bp_interpret === 'สูง' || h.bp_interpret === 'ค่อนข้างสูง') {
                        high++;
                    } else {
                        normal++;
                    }
                }
            });
            
            if (totalWithData > 0) {
                highBPPercent.push(Math.round((high / totalWithData) * 100));
                normalBPPercent.push(Math.round((normal / totalWithData) * 100));
            } else {
                highBPPercent.push(0);
                normalBPPercent.push(0);
            }
        });
        
        chartData.datasets = [
            {
                label: 'ความดันสูง/เฝ้าระวัง (%)',
                data: highBPPercent,
                borderColor: '#d32f2f',
                backgroundColor: 'rgba(211, 47, 47, 0.1)',
                tension: 0.3,
                fill: true
            },
            {
                label: 'ความดันปกติ (%)',
                data: normalBPPercent,
                borderColor: '#0a4d46',
                backgroundColor: 'rgba(10, 77, 70, 0.1)',
                tension: 0.3,
                fill: true
            }
        ];
    } else if (selector === 'sugar') {
        // High Blood Sugar percentages
        let diabetesPercent = [];
        let normalPercent = [];
        
        years.forEach(year => {
            let totalWithData = 0;
            let high = 0, normal = 0;
            
            monks.forEach(m => {
                const h = m.history[year];
                if (h && h.sugar) {
                    totalWithData++;
                    if (h.sugar_interpret && h.sugar_interpret.includes('เสี่ยง')) {
                        high++;
                    } else {
                        normal++;
                    }
                }
            });
            
            if (totalWithData > 0) {
                diabetesPercent.push(Math.round((high / totalWithData) * 100));
                normalPercent.push(Math.round((normal / totalWithData) * 100));
            } else {
                diabetesPercent.push(0);
                normalPercent.push(0);
            }
        });
        
        chartData.datasets = [
            {
                label: 'เสี่ยงเบาหวาน/น้ำตาลสูง (%)',
                data: diabetesPercent,
                borderColor: '#ed6c02',
                backgroundColor: 'rgba(237, 108, 2, 0.1)',
                tension: 0.3,
                fill: true
            },
            {
                label: 'น้ำตาลปกติ (%)',
                data: normalPercent,
                borderColor: '#2e7d32',
                backgroundColor: 'rgba(46, 125, 50, 0.1)',
                tension: 0.3,
                fill: true
            }
        ];
    }
    
    // Create new chart instance
    trendChart = new Chart(ctx, {
        type: 'line',
        data: chartData,
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'top',
                    labels: {
                        font: { family: 'Sarabun' }
                    }
                }
            },
            scales: {
                y: {
                    min: 0,
                    max: 100,
                    ticks: {
                        callback: function(value) { return value + "%" }
                    }
                }
            }
        }
    });
}

// Populate Folder Dropdown options in registration form
function populateFolderSelectOptions() {
    const select = document.getElementById('form-folder-name');
    // We already have options hardcoded in HTML, but we can verify if needed.
}

// Populate Monks Registry Table
function populateMonksTable(filteredMonks = null) {
    const tableBody = document.getElementById('monks-table-body');
    tableBody.innerHTML = '';
    
    const monks = filteredMonks || dbData.monks;
    
    if (monks.length === 0) {
        tableBody.innerHTML = '<tr><td colspan="9" style="text-align:center; padding:30px; color:var(--text-secondary);">ไม่พบข้อมูลพระสงฆ์ตามเงื่อนไขที่ค้นหา</td></tr>';
        return;
    }
    
    monks.forEach((m, index) => {
        // Fetch 2569 latest health metrics
        const h69 = m.history['2569'] || {};
        
        const age = h69.age || m.history['2568']?.age + 1 || m.history['2567']?.age + 2 || '-';
        const weight = h69.weight || '-';
        const height = h69.height || '-';
        const bmi = h69.bmi || '-';
        const bmiInterpret = h69.bmi_interpret || 'ไม่มีข้อมูล';
        const bp = h69.bp || '-';
        const sugar = h69.sugar || '-';
        const disease = h69.disease || m.history['2568']?.disease || m.history['2567']?.disease || 'ไม่มี';
        
        // Document badge mapping
        let docsBadge = '';
        if (m.images && m.images.length > 0) {
            m.images.forEach(img => {
                let colorClass = 'badge-info';
                let iconChar = '📄';
                if (img.type === 'registration') {
                    colorClass = 'badge-normal';
                    iconChar = '📇 ทะเบียน';
                } else if (img.type === 'insurance') {
                    colorClass = 'badge-info';
                    iconChar = '🛡️ ประกัน';
                } else if (img.type === 'living_will') {
                    colorClass = 'badge-warning';
                    iconChar = '📔 เบาใจ';
                } else if (img.type === 'volunteer_certificate') {
                    colorClass = 'badge-danger';
                    iconChar = '🏅 อสว.';
                }
                docsBadge += `<span class="badge ${colorClass}" style="margin: 2px; font-size:10px; padding: 2px 6px;">${iconChar}</span>`;
            });
        } else {
            docsBadge = '<span style="color:var(--text-light); font-size:12px;">ไม่มี</span>';
        }
        
        // BMI interpretation badge color
        let bmiBadgeClass = 'badge-normal';
        if (bmiInterpret.includes('อ้วน ระดับ 3')) bmiBadgeClass = 'badge-danger';
        else if (bmiInterpret.includes('อ้วน ระดับ 2')) bmiBadgeClass = 'badge-danger';
        else if (bmiInterpret.includes('อ้วน ระดับ 1')) bmiBadgeClass = 'badge-warning';
        else if (bmiInterpret.includes('มากกว่าเกณฑ์') || bmiInterpret.includes('ท้วม')) bmiBadgeClass = 'badge-warning';
        else if (bmiInterpret === 'ไม่มีข้อมูล') bmiBadgeClass = 'badge-info';
        
        // Add row
        const row = document.createElement('tr');
        row.onclick = () => openProfileModal(m.id);
        row.innerHTML = `
            <td>${index + 1}</td>
            <td>
                <strong>${m.dharma_name}</strong>
                ${m.lay_name ? `<br><small style="color:var(--text-secondary)">เดิม: ${m.lay_name}</small>` : ''}
            </td>
            <td>${age}</td>
            <td><span style="font-size:13px;">${disease}</span></td>
            <td>${bmi}</td>
            <td><span class="badge ${bmiBadgeClass}">${bmiInterpret}</span></td>
            <td>${bp}</td>
            <td>${sugar}</td>
            <td><div style="display:flex; flex-wrap:wrap;">${docsBadge}</div></td>
        `;
        tableBody.appendChild(row);
    });
}

// Filter Monks Table based on Search & Dropdowns
function filterMonksTable() {
    const searchVal = cleanCompareText(document.getElementById('search-monk').value);
    const obeseVal = document.getElementById('filter-obesity').value;
    const diseaseVal = document.getElementById('filter-disease').value;
    
    const filtered = dbData.monks.filter(m => {
        // 1. Text Search
        const nameMatch = cleanCompareText(m.dharma_name).includes(searchVal) || 
                          cleanCompareText(m.lay_name).includes(searchVal);
                          
        let diseaseMatch = false;
        for (const y in m.history) {
            if (cleanCompareText(m.history[y].disease).includes(searchVal)) {
                diseaseMatch = true;
            }
        }
        
        const matchesText = nameMatch || diseaseMatch;
        if (!matchesText) return false;
        
        // Latest year health record for category checks
        const h69 = m.history['2569'] || m.history['2568'] || m.history['2567'] || {};
        
        // 2. Obesity Filter
        if (obeseVal) {
            const interp = h69.bmi_interpret || '';
            if (obeseVal === 'ปกติ' && !(interp.includes('ปกติ') || interp.includes('สุขภาพดี'))) return false;
            if (obeseVal === 'ท้วม' && !interp.includes('มากกว่าเกณฑ์')) return false;
            if (obeseVal === 'อ้วน' && !interp.includes('อ้วน')) return false;
            if (obeseVal === 'อ้วน1' && !interp.includes('อ้วน ระดับ 1')) return false;
            if (obeseVal === 'อ้วน2' && !interp.includes('อ้วน ระดับ 2')) return false;
            if (obeseVal === 'อ้วน3' && !interp.includes('อ้วน ระดับ 3')) return false;
        }
        
        // 3. Chronic Disease Filter
        if (diseaseVal) {
            let hasSelectedDisease = false;
            for (const y in m.history) {
                const dis = m.history[y].disease || '';
                if (diseaseVal === 'ไม่มี' && (dis === 'ไม่มี' || dis === '')) hasSelectedDisease = true;
                else if (diseaseVal !== 'ไม่มี' && dis.includes(diseaseVal)) hasSelectedDisease = true;
            }
            if (!hasSelectedDisease) return false;
        }
        
        return true;
    });
    
    populateMonksTable(filtered);
}

// Clean text for robust comparison
function cleanCompareText(text) {
    if (!text) return '';
    return text.toString().replace(/\s+/g, '').toLowerCase();
}

// Open Monk Profile Modal
function openProfileModal(monkId) {
    activeModalMonkId = monkId;
    const monk = dbData.monks.find(m => m.id === monkId);
    if (!monk) return;
    
    // Set Header
    document.getElementById('modal-title-dharma').innerText = monk.dharma_name;
    document.getElementById('modal-title-lay').innerText = monk.lay_name ? `ชื่อเดิม: ${monk.lay_name}` : '';
    
    // Set Card Summary
    document.getElementById('modal-card-name').innerText = monk.dharma_name;
    
    const h69 = monk.history['2569'] || monk.history['2568'] || monk.history['2567'] || {};
    const age = h69.age || '-';
    document.getElementById('modal-card-status').innerText = `อายุ ${age} ปี | วัดวังหิน พิษณุโลก`;
    
    // Show volunteer tag if health volunteer monk
    const volBadge = document.getElementById('modal-volunteer-badge');
    const isVol = monk.folder_name === "6 พระน้อย วชิรญาโณ (เพ็งพันธ์)" || 
                  monk.folder_name === "9 พระปรัตถกร ฐานวโร (รติเสกสกุล)" || 
                  (monk.images && monk.images.some(img => img.type === 'volunteer_certificate'));
    volBadge.style.display = isVol ? 'inline-block' : 'none';
    
    // Set Details info
    document.getElementById('modal-info-dharma').innerText = monk.dharma_name;
    document.getElementById('modal-info-lay').innerText = monk.lay_name || '-';
    document.getElementById('modal-info-idcard').innerText = monk.history['2567']?.id_card || 'ไม่ระบุ';
    document.getElementById('modal-info-disease').innerText = h69.disease || 'ไม่มี';
    
    // Build History Timeline table
    const tbody = document.getElementById('modal-history-tbody');
    tbody.innerHTML = '';
    
    const years = ['2569', '2568', '2567'];
    years.forEach(year => {
        const h = monk.history[year];
        const tr = document.createElement('tr');
        if (h) {
            let bmiClass = 'badge-normal';
            if (h.bmi_interpret?.includes('อ้วน ระดับ 3')) bmiClass = 'badge-danger';
            else if (h.bmi_interpret?.includes('อ้วน ระดับ 2')) bmiClass = 'badge-danger';
            else if (h.bmi_interpret?.includes('อ้วน ระดับ 1')) bmiClass = 'badge-warning';
            
            let bpClass = 'badge-normal';
            if (h.bp_interpret === 'สูง') bpClass = 'badge-danger';
            else if (h.bp_interpret === 'ค่อนข้างสูง') bpClass = 'badge-warning';
            
            let sugarClass = 'badge-normal';
            if (h.sugar_interpret?.includes('สูง') || h.sugar_interpret?.includes('เสี่ยง')) sugarClass = 'badge-warning';

            tr.innerHTML = `
                <td><strong>${year}</strong></td>
                <td>${h.age || '-'}</td>
                <td>${h.weight || '-'}</td>
                <td>${h.height || '-'}</td>
                <td>${h.waist || '-'}</td>
                <td>${h.bmi || '-'}</td>
                <td><span class="badge ${bmiClass}">${h.bmi_interpret || '-'}</span></td>
                <td>${h.bp || '-'}</td>
                <td><span class="badge ${bpClass}">${h.bp_interpret || '-'}</span></td>
                <td>${h.sugar || '-'}</td>
                <td><span class="badge ${sugarClass}">${h.sugar_interpret || '-'}</span></td>
                <td>${h.disease || 'ไม่มี'}</td>
            `;
        } else {
            tr.innerHTML = `
                <td><strong>${year}</strong></td>
                <td colspan="11" style="text-align:center; color:var(--text-light); font-style:italic;">ไม่มีข้อมูลตรวจสุขภาพในปีนี้</td>
            `;
        }
        tbody.appendChild(tr);
    });
    
    // Build Documents Gallery
    const docsGrid = document.getElementById('modal-docs-grid');
    docsGrid.innerHTML = '';
    
    if (monk.images && monk.images.length > 0) {
        monk.images.forEach(img => {
            const card = document.createElement('div');
            card.className = 'doc-card';
            
            // Icon choosing
            let iconStr = 'file-text';
            let label = 'เอกสาร';
            if (img.type === 'registration') {
                iconStr = 'contact';
                label = 'ทะเบียนประวัติ';
            } else if (img.type === 'insurance') {
                iconStr = 'shield';
                label = 'สิทธิ์รักษา/ประกัน';
            } else if (img.type === 'living_will') {
                iconStr = 'book-open';
                label = 'สมุดเบาใจ';
            } else if (img.type === 'volunteer_certificate') {
                iconStr = 'award';
                label = 'ใบประกาศ อสว.';
            }
            
            card.onclick = () => openLightbox(label, img.relative_path, img.file_id);
            card.innerHTML = `
                <div class="doc-icon"><i data-lucide="${iconStr}"></i></div>
                <div class="doc-name">${label}</div>
                <div class="doc-type">${img.file_name}</div>
            `;
            docsGrid.appendChild(card);
        });
        lucide.createIcons();
    } else {
        docsGrid.innerHTML = '<div style="grid-column: span 4; text-align:center; padding: 20px; color:var(--text-light);">ไม่มีเอกสารสแกนในแฟ้มประวัติ</div>';
    }
    
    // Display Modal
    document.getElementById('profile-modal-overlay').classList.add('active');
}

function closeProfileModal() {
    document.getElementById('profile-modal-overlay').classList.remove('active');
}

// Lightbox / Image Viewer logic
function openLightbox(title, relativePath, fileId = null) {
    const lightbox = document.getElementById('lightbox-overlay');
    const img = document.getElementById('lightbox-img');
    const dlLink = document.getElementById('lightbox-download-link');
    
    document.getElementById('lightbox-title').innerText = title;
    
    // กำหนดรูปภาพที่จะแสดงผล
    if (fileId) {
        // ดึงไฟล์จาก Google Drive โดยแสดงผลเป็นพรีวิว (sz=w1000 เพื่อความรวดเร็วและชัดเจน)
        img.src = `https://drive.google.com/thumbnail?id=${fileId}&sz=w1000`;
        
        // หากโหลดรูปภาพจาก Google Drive ล้มเหลว (เช่น ติดปัญหาแชร์ สิทธิ์บัญชี หรือ CORS) ให้โหลดจากไฟล์ในเครื่องคอมพิวเตอร์แทน
        img.onerror = () => {
            console.warn(`Failed to load image from Google Drive (file_id: ${fileId}), falling back to local path: ${relativePath}`);
            img.onerror = null; // ป้องกันการวนลูปซ้ำหากไฟล์ในเครื่องไม่มีเช่นกัน
            img.src = encodeURI(relativePath);
        };
    } else {
        // ดึงจากคอมพิวเตอร์โลคอล
        img.src = encodeURI(relativePath);
        img.onerror = null;
    }
    
    // Setup download button click action
    dlLink.onclick = () => {
        const a = document.createElement('a');
        if (fileId) {
            a.href = `https://drive.google.com/uc?export=download&id=${fileId}`;
            a.download = relativePath ? relativePath.split('/').pop() : 'document.png';
        } else {
            a.href = img.src;
            a.download = relativePath.split('/').pop();
        }
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
    };
    
    resetZoomImage();
    
    lightbox.classList.add('active');
    
    // Setup ESC key close listener
    window.addEventListener('keydown', handleEscKey);
}

function closeLightbox() {
    document.getElementById('lightbox-overlay').classList.remove('active');
    window.removeEventListener('keydown', handleEscKey);
}

function handleEscKey(e) {
    if (e.key === 'Escape') {
        closeLightbox();
    }
}

// Zoom and Pan Handlers
function zoomImage(amount) {
    zoomLevel += amount;
    if (zoomLevel < 0.5) zoomLevel = 0.5;
    if (zoomLevel > 4) zoomLevel = 4;
    updateImageTransform();
}

function resetZoomImage() {
    zoomLevel = 1.0;
    translateX = 0;
    translateY = 0;
    updateImageTransform();
}

function updateImageTransform() {
    const img = document.getElementById('lightbox-img');
    img.style.transform = `scale(${zoomLevel}) translate(${translateX}px, ${translateY}px)`;
}

// Drag & Pan Logic
function startDrag(e) {
    e.preventDefault();
    isDragging = true;
    startX = e.clientX - translateX;
    startY = e.clientY - translateY;
    
    document.addEventListener('mousemove', dragImage);
    document.addEventListener('mouseup', stopDrag);
}

function dragImage(e) {
    if (!isDragging) return;
    translateX = e.clientX - startX;
    translateY = e.clientY - startY;
    updateImageTransform();
}

function stopDrag() {
    isDragging = false;
    document.removeEventListener('mousemove', dragImage);
    document.removeEventListener('mouseup', stopDrag);
}

// Handle Add/Edit Monk Form Submission
function handleFormSubmit(e) {
    e.preventDefault();
    
    const dharmaName = document.getElementById('form-dharma-name').value.trim();
    const layName = document.getElementById('form-lay-name').value.trim();
    const folderName = document.getElementById('form-folder-name').value;
    const isVolunteer = document.getElementById('form-is-volunteer').value === 'true';
    
    const ageVal = parseInt(document.getElementById('form-health-age').value);
    const diseaseVal = document.getElementById('form-health-disease').value.trim() || 'ไม่มี';
    const wVal = parseFloat(document.getElementById('form-health-weight').value);
    const hVal = parseFloat(document.getElementById('form-health-height').value);
    const bpVal = document.getElementById('form-health-bp').value.trim();
    const sugarVal = parseInt(document.getElementById('form-health-sugar').value);
    
    // Check if editing or adding new
    const monkId = document.getElementById('form-monk-id').value || 'monk_' + (dbData.monks.length + 1).toString().padStart(2, '0');
    
    let monk = dbData.monks.find(m => m.id === monkId);
    
    // Calculate BMI and interpretations
    let bmi = null;
    let bmiInterpret = '';
    if (wVal && hVal) {
        bmi = parseFloat((wVal / ((hVal / 100) ** 2)).toFixed(2));
        if (bmi < 18.5) bmiInterpret = "น้ำหนักน้อยกว่าเกณฑ์";
        else if (bmi < 23) bmiInterpret = "สุขภาพดี(ปกติ)";
        else if (bmi < 25) bmiInterpret = "น้ำหนักมากกว่าเกณฑ์";
        else if (bmi < 30) bmiInterpret = "โรคอ้วน ระดับ 1";
        else if (bmi < 35) bmiInterpret = "โรคอ้วน ระดับ 2";
        else bmiInterpret = "โรคอ้วน ระดับ 3";
    }
    
    let bpInterpret = 'ปกติ';
    if (bpVal && bpVal.includes('/')) {
        try {
            const [sys, dia] = bpVal.split('/').map(Number);
            if (sys >= 140 || dia >= 90) bpInterpret = 'สูง';
            else if (sys >= 130 || dia >= 85) bpInterpret = 'ค่อนข้างสูง';
        } catch (err) {}
    }
    
    let sugarInterpret = 'ปกติ';
    if (sugarVal) {
        if (sugarVal >= 126) sugarInterpret = 'เสี่ยงเบาหวาน (สูง)';
        else if (sugarVal >= 100) sugarInterpret = 'เสี่ยงเบาหวาน (เฝ้าระวัง)';
    }

    const latestHistory = {
        name_in_sheet: dharmaName,
        age: ageVal || null,
        weight: wVal || null,
        height: hVal || null,
        bmi: bmi,
        bmi_interpret: bmiInterpret || null,
        bp: bpVal || null,
        bp_interpret: bpInterpret,
        sugar: sugarVal || null,
        sugar_interpret: sugarInterpret,
        disease: diseaseVal
    };

    if (monk) {
        // Edit existing
        monk.dharma_name = dharmaName;
        monk.lay_name = layName;
        monk.folder_name = folderName || null;
        monk.history['2569'] = latestHistory;
        monk.images = JSON.parse(JSON.stringify(formTempImages));
        showToast('แก้ไขข้อมูลสำเร็จ', 'success');
    } else {
        // Add new
        const newMonk = {
            id: monkId,
            folder_name: folderName || null,
            lay_name: layName,
            dharma_name: dharmaName,
            display_name: `${dharmaName} (${layName})`,
            images: JSON.parse(JSON.stringify(formTempImages)),
            history: {
                '2569': latestHistory
            }
        };
        
        // Link scanned images automatically if folder name matches
        if (folderName && newMonk.images.length === 0) {
            // Check folders logic (preloaded in other monks)
            const matchedFolderMonk = dbData.monks.find(m => m.folder_name === folderName);
            if (matchedFolderMonk) {
                newMonk.images = JSON.parse(JSON.stringify(matchedFolderMonk.images));
            }
        }
        
        dbData.monks.push(newMonk);
        showToast('ลงทะเบียนพระภิกษุสงฆ์รูปใหม่สำเร็จ', 'success');
    }
    
    // Refresh App UI
    initializeApplication();
    
    // Auto-save database to disk!
    saveDatabaseToServer();
    
    // Switch to Registry
    switchTab('registry');
    resetForm();
}

// Reset Monk form fields
function resetForm(showNotification = true) {
    document.getElementById('monk-registration-form').reset();
    document.getElementById('form-monk-id').value = '';
    
    formTempImages = [];
    document.getElementById('form-docs-list').innerHTML = '';
    
    // Hide delete button
    const deleteBtn = document.getElementById('form-delete-monk-btn');
    if (deleteBtn) deleteBtn.style.display = 'none';
    
    // Reset page and submit buttons to defaults
    document.getElementById('current-page-title').innerText = 'ลงทะเบียนพระภิกษุสงฆ์และบันทึกประวัติ';
    document.getElementById('current-page-subtitle').innerText = 'ลงทะเบียนข้อมูลส่วนบุคคล เพิ่มแฟ้มเอกสาร และผลตรวจสุขภาพปีล่าสุด';
    
    const submitBtn = document.querySelector('#monk-registration-form button[type="submit"] span');
    if (submitBtn) submitBtn.innerText = 'บันทึกข้อมูลพระสงฆ์';
    
    if (showNotification) {
        showToast('ล้างข้อมูลหน้าฟอร์มแล้ว', 'info');
    }
}

// Toast Notifications Helper
function showToast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    
    let iconStr = 'check-circle';
    if (type === 'error') iconStr = 'alert-octagon';
    else if (type === 'info') iconStr = 'info';
    
    toast.innerHTML = `
        <i data-lucide="${iconStr}"></i>
        <span class="toast-message">${message}</span>
    `;
    container.appendChild(toast);
    lucide.createIcons();
    
    // Fade out and remove toast after 4 seconds
    setTimeout(() => {
        toast.style.animation = 'fadeOut 0.5s ease forwards';
        setTimeout(() => {
            container.removeChild(toast);
        }, 500);
    }, 4000);
}

// Export database JSON file
function exportDatabaseJSON() {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(dbData, null, 2));
    const dlAnchorElem = document.createElement('a');
    dlAnchorElem.setAttribute("href", dataStr);
    dlAnchorElem.setAttribute("download", "data.json");
    document.body.appendChild(dlAnchorElem);
    dlAnchorElem.click();
    document.body.removeChild(dlAnchorElem);
    
    showToast('ดาวน์โหลดฐานข้อมูล data.json เรียบร้อยแล้ว โปรดคัดลอกไฟล์นี้ไปทับไฟล์เดิมในโฟลเดอร์', 'success');
}

// Dark/Light Theme toggling
function toggleTheme() {
    const checkbox = document.getElementById('dark-mode-checkbox');
    if (checkbox.checked) {
        document.documentElement.setAttribute('data-theme', 'dark');
        localStorage.setItem('theme', 'dark');
    } else {
        document.documentElement.setAttribute('data-theme', 'light');
        localStorage.setItem('theme', 'light');
    }
}

// Edit Monk from Modal trigger
function editMonkFromModal() {
    if (!activeModalMonkId) return;
    const monk = dbData.monks.find(m => m.id === activeModalMonkId);
    if (!monk) return;
    
    // Fill Form fields
    document.getElementById('form-monk-id').value = monk.id;
    document.getElementById('form-dharma-name').value = monk.dharma_name || '';
    document.getElementById('form-lay-name').value = monk.lay_name || '';
    document.getElementById('form-folder-name').value = monk.folder_name || '';
    
    // Check if volunteer
    const isVol = monk.folder_name === "6 พระน้อย วชิรญาโณ (เพ็งพันธ์)" || 
                  monk.folder_name === "9 พระปรัตถกร ฐานวโร (รติเสกสกุล)" || 
                  (monk.images && monk.images.some(img => img.type === 'volunteer_certificate'));
    document.getElementById('form-is-volunteer').value = isVol ? 'true' : 'false';
    
    // Health data (latest year 2569, fallback to 2568 / 2567)
    const h = monk.history['2569'] || monk.history['2568'] || monk.history['2567'] || {};
    document.getElementById('form-health-age').value = h.age || '';
    document.getElementById('form-health-disease').value = h.disease || 'ไม่มี';
    document.getElementById('form-health-weight').value = h.weight || '';
    document.getElementById('form-health-height').value = h.height || '';
    document.getElementById('form-health-bp').value = h.bp || '';
    document.getElementById('form-health-sugar').value = h.sugar || '';
    
    // Load existing images
    formTempImages = JSON.parse(JSON.stringify(monk.images || []));
    renderFormImagesEditor();
    
    // Switch to Registration Tab
    switchTab('add-monk');
    
    // Show delete button when editing
    const deleteBtn = document.getElementById('form-delete-monk-btn');
    if (deleteBtn) deleteBtn.style.display = 'flex';
    
    // Update headers and submit button text
    document.getElementById('current-page-title').innerText = 'แก้ไขข้อมูลประวัติสุขภาพพระสงฆ์';
    document.getElementById('current-page-subtitle').innerText = `กำลังแก้ไขข้อมูลของ: ${monk.dharma_name}`;
    
    const submitBtn = document.querySelector('#monk-registration-form button[type="submit"] span');
    if (submitBtn) submitBtn.innerText = 'บันทึกการแก้ไขข้อมูล';
    
    closeProfileModal();
    showToast('โหลดข้อมูลเข้าฟอร์มสำเร็จ สามารถแก้ไขได้ทันที', 'info');
}

// Render Document Editor in the registration form
function renderFormImagesEditor() {
    const list = document.getElementById('form-docs-list');
    list.innerHTML = '';
    
    if (formTempImages.length === 0) {
        list.innerHTML = '<div style="color:var(--text-light); text-align:center; font-style:italic; font-size:13px; padding:10px;">ยังไม่มีเอกสารแนบในแฟ้มประวัติ</div>';
        return;
    }
    
    formTempImages.forEach((img, index) => {
        let typeText = 'เอกสารอื่นๆ';
        let badgeClass = 'badge-info';
        
        if (img.type === 'registration') {
            typeText = 'ทะเบียนประวัติ';
            badgeClass = 'badge-normal';
        } else if (img.type === 'insurance') {
            typeText = 'สิทธิ์รักษา/ประกัน';
            badgeClass = 'badge-info';
        } else if (img.type === 'living_will') {
            typeText = 'สมุดเบาใจ';
            badgeClass = 'badge-warning';
        } else if (img.type === 'volunteer_certificate') {
            typeText = 'ใบประกาศ อสว.';
            badgeClass = 'badge-danger';
        }
        
        const row = document.createElement('div');
        row.style.display = 'flex';
        row.style.alignItems = 'center';
        row.style.justifyContent = 'space-between';
        row.style.padding = '8px 12px';
        row.style.backgroundColor = 'var(--surface)';
        row.style.borderRadius = '6px';
        row.style.border = '1px solid var(--border)';
        
        row.innerHTML = `
            <div style="display:flex; align-items:center; gap:12px;">
                <span class="badge ${badgeClass}" style="font-size: 11px;">${typeText}</span>
                <span style="font-size: 13px; font-weight:600; font-family:monospace; color:var(--text-primary);">${img.file_name}</span>
            </div>
            <button type="button" onclick="deleteFormImageReference(${index})" style="background:transparent; border:none; color:var(--danger); cursor:pointer; font-size:16px; display:flex; align-items:center;">
                <i data-lucide="trash-2" style="width: 16px; height: 16px;"></i>
            </button>
        `;
        list.appendChild(row);
    });
    
    lucide.createIcons();
}

// Upload scanned image reference to server and save
async function uploadFormImageReference() {
    const fileInput = document.getElementById('form-new-doc-file');
    const docTypeSelect = document.getElementById('form-new-doc-type');
    const folderSelect = document.getElementById('form-folder-name');
    const uploadBtn = document.getElementById('form-upload-doc-btn');
    
    const file = fileInput.files[0];
    const type = docTypeSelect.value;
    const folder = folderSelect.value;
    
    if (!file) {
        showToast('กรุณาเลือกไฟล์ภาพสแกนเอกสารก่อนกดอัปโหลด', 'error');
        return;
    }
    
    const filename = file.name;
    
    // Check duplicate filename in formTempImages
    if (formTempImages.some(img => img.file_name.toLowerCase() === filename.toLowerCase())) {
        showToast('มีไฟล์ชื่อนี้อยู่ในรายการเอกสารของพระสงฆ์รูปนี้แล้ว', 'error');
        return;
    }
    
    // Set UI to loading state
    uploadBtn.disabled = true;
    const originalText = uploadBtn.innerHTML;
    uploadBtn.innerHTML = 'กำลังอัปโหลด...';
    
    if (GOOGLE_SCRIPT_URL) {
        // อัปโหลดตรงเข้า Google Drive ผ่าน Apps Script
        try {
            const reader = new FileReader();
            reader.readAsDataURL(file);
            reader.onload = async () => {
                const dataUrl = reader.result;
                const base64String = dataUrl.split(',')[1];
                
                try {
                    const response = await fetch(GOOGLE_SCRIPT_URL, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'text/plain;charset=utf-8' // ป้องกัน CORS OPTIONS Preflight
                        },
                        body: JSON.stringify({
                            action: 'upload-document',
                            folder: folder,
                            filename: filename,
                            mimeType: file.type,
                            fileBase64: base64String
                        })
                    });
                    
                    if (!response.ok) throw new Error('Upload to Google Drive failed');
                    const res = await response.json();
                    
                    if (res.status === 'success') {
                        formTempImages.push({
                            file_name: res.file_name,
                            type: type,
                            relative_path: res.relative_path,
                            file_id: res.file_id
                        });
                        
                        fileInput.value = '';
                        renderFormImagesEditor();
                        showToast(`อัปโหลดไฟล์สำเร็จและบันทึกใน Google Drive แล้ว`, 'success');
                    } else {
                        showToast('อัปโหลดไฟล์ล้มเหลว: ' + res.message, 'error');
                    }
                } catch (err) {
                    console.error('Upload error:', err);
                    showToast('การเชื่อมต่อกับ Google Apps Script ล้มเหลว', 'error');
                } finally {
                    uploadBtn.disabled = false;
                    uploadBtn.innerHTML = originalText;
                }
            };
        } catch (err) {
            console.error('File reading error:', err);
            showToast('ไม่สามารถอ่านไฟล์ภาพในเครื่องได้', 'error');
            uploadBtn.disabled = false;
            uploadBtn.innerHTML = originalText;
        }
        return;
    }
    
    // โหมดประมวลผลไฟล์ภายในเครื่องคอมพิวเตอร์ (Local python server.py)
    const formData = new FormData();
    formData.append('folder', folder);
    formData.append('file', file);
    
    try {
        const response = await fetch('/api/upload-document', {
            method: 'POST',
            body: formData
        });
        
        if (!response.ok) throw new Error('Upload failed');
        
        const res = await response.json();
        if (res.status === 'success') {
            formTempImages.push({
                file_name: res.file_name,
                type: type,
                relative_path: res.relative_path
            });
            
            fileInput.value = '';
            renderFormImagesEditor();
            showToast(`อัปโหลดและบันทึกไฟล์ ${res.file_name} ลงโฟลเดอร์เรียบร้อยแล้ว`, 'success');
        } else {
            showToast('อัปโหลดไฟล์ล้มเหลว: ' + res.message, 'error');
        }
    } catch (error) {
        console.error('Upload error:', error);
        showToast('ไม่สามารถอัปโหลดไฟล์ได้ (กรุณาเปิดรันเซิร์ฟเวอร์ server.py ก่อน)', 'error');
    } finally {
        uploadBtn.disabled = false;
        uploadBtn.innerHTML = originalText;
    }
}

// Delete document reference from list
function deleteFormImageReference(index) {
    if (index >= 0 && index < formTempImages.length) {
        const removed = formTempImages[index].file_name;
        formTempImages.splice(index, 1);
        renderFormImagesEditor();
        showToast(`นำไฟล์ ${removed} ออกจากรายการชั่วคราวแล้ว`, 'info');
    }
}

// Auto-save database to disk / Google Drive
async function saveDatabaseToServer() {
    if (GOOGLE_SCRIPT_URL) {
        try {
            const response = await fetch(GOOGLE_SCRIPT_URL, {
                method: 'POST',
                headers: {
                    'Content-Type': 'text/plain;charset=utf-8' // ป้องกัน CORS OPTIONS Preflight
                },
                body: JSON.stringify({
                    action: "save-database",
                    data: dbData
                })
            });
            
            if (!response.ok) throw new Error('Failed to save to Google Drive');
            const res = await response.json();
            if (res.status === 'success') {
                showToast('บันทึกข้อมูลลง Google Drive สำเร็จ!', 'success');
            } else {
                showToast('บันทึกข้อมูลล้มเหลว: ' + res.message, 'error');
            }
        } catch (error) {
            console.error('Error saving database to Google Script:', error);
            showToast('บันทึกข้อมูลสำเร็จในความจำเบราว์เซอร์แล้ว แต่ส่งไป Google Drive ไม่สำเร็จ', 'warning');
        }
        return;
    }
    
    try {
        const response = await fetch('/api/save-database', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(dbData)
        });
        
        if (!response.ok) throw new Error('Failed to save database');
        
        const res = await response.json();
        if (res.status === 'success') {
            showToast('บันทึกข้อมูลลงฐานข้อมูล data.json เรียบร้อยแล้ว!', 'success');
        } else {
            showToast('บันทึกข้อมูลสำเร็จ แต่เขียนลงไฟล์ไม่สำเร็จ: ' + res.message, 'warning');
        }
    } catch (error) {
        console.error('Error saving database to server:', error);
        showToast('บันทึกข้อมูลสำเร็จชั่วคราวในความจำเบราว์เซอร์ แต่เขียนลงไฟล์ data.json ไม่ได้ (เซิร์ฟเวอร์ไม่ได้เปิด)', 'warning');
    }
}

// โหลดโค้ด Google Apps Script มาแสดงผลในช่อง Textarea เพื่อให้คัดลอกง่าย
async function populateAppsScriptCode() {
    try {
        const response = await fetch('google_apps_script.js');
        if (response.ok) {
            const text = await response.text();
            document.getElementById('apps-script-code-textarea').value = text;
        }
    } catch (err) {
        console.error('Failed to load Google Apps Script code for display:', err);
    }
}

// อัปเดต UI ของหน้าตั้งค่าการเชื่อมต่อ Cloud
function updateSettingsUI() {
    const badge = document.getElementById('cloud-status-badge');
    const input = document.getElementById('settings-script-url');
    
    if (GOOGLE_SCRIPT_URL) {
        badge.className = 'badge badge-normal';
        badge.innerHTML = `<i data-lucide="cloud" style="width: 14px; height: 14px; margin-right: 5px; vertical-align: middle;"></i> เชื่อมต่อระบบ Cloud เรียบร้อยแล้ว`;
        input.value = GOOGLE_SCRIPT_URL;
    } else {
        badge.className = 'badge badge-danger';
        badge.innerHTML = `<i data-lucide="cloud-off" style="width: 14px; height: 14px; margin-right: 5px; vertical-align: middle;"></i> โหมดเครื่องคอมพิวเตอร์ (Local Offline)`;
        input.value = '';
    }
    lucide.createIcons();
}

// บันทึกและทดสอบเชื่อมต่อ Google Drive
function saveCloudSettings() {
    const urlInput = document.getElementById('settings-script-url').value.trim();
    if (!urlInput) {
        showToast('กรุณากรอก URL ของ Google Apps Script Web App', 'error');
        return;
    }
    
    if (!urlInput.startsWith('https://script.google.com/')) {
        showToast('URL ไม่ถูกต้อง ต้องขึ้นต้นด้วย https://script.google.com/', 'error');
        return;
    }
    
    localStorage.setItem('google_script_url', urlInput);
    GOOGLE_SCRIPT_URL = urlInput;
    showToast('บันทึกการเชื่อมต่อสำเร็จ! กำลังซิงค์ข้อมูล...', 'success');
    
    loadDatabase();
    updateSettingsUI();
}

// ยกเลิกเชื่อมต่อ Cloud กลับมาใช้ฐานข้อมูลจำลอง/คอมพิวเตอร์ธรรมดา
function disconnectCloud() {
    localStorage.removeItem('google_script_url');
    GOOGLE_SCRIPT_URL = "";
    showToast('ยกเลิกเชื่อมต่อระบบ Cloud แล้ว', 'info');
    
    loadDatabase();
    updateSettingsUI();
}

// คัดลอกโค้ดสคริปต์ลงคลิปบอร์ด
function copyScriptCode() {
    const textarea = document.getElementById('apps-script-code-textarea');
    textarea.select();
    document.execCommand('copy');
    showToast('คัดลอกรหัสสคริปต์ลงคลิปบอร์ดแล้ว พร้อมนำไปวางใน Google Apps Script', 'success');
}

// คำนวณ SHA-256 ของรหัสผ่านเพื่อความปลอดภัย (เลี่ยงการเก็บแบบข้อความดิบ)
async function sha256(message) {
    const msgBuffer = new TextEncoder().encode(message);
    const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
    return hashHex;
}

// ตรวจสอบและแสดงผลหน้าล็อกอินตามสถานะการเข้าสู่ระบบ
function checkLoginState() {
    const loggedIn = sessionStorage.getItem('isLoggedIn') === 'true';
    const overlay = document.getElementById('login-overlay');
    if (loggedIn) {
        overlay.classList.remove('active');
    } else {
        overlay.classList.add('active');
    }
}

// ตรวจสอบการส่งแบบฟอร์มล็อกอิน
async function handleLoginSubmit(e) {
    e.preventDefault();
    const pwInput = document.getElementById('login-password').value;
    const hashed = await sha256(pwInput);
    
    // รหัสผ่านคือ "watwanghin99" (ตรวจสอบด้วย SHA-256 เพื่อความปลอดภัยของรหัสผ่าน)
    const correctHash = 'c95d212c9cb02af457011c5b2d28967c40596e74ad8a99ee91afba35f139199f';
    
    if (hashed === correctHash) {
        sessionStorage.setItem('isLoggedIn', 'true');
        showToast('เข้าสู่ระบบสำเร็จ ยินดีต้อนรับ', 'success');
        document.getElementById('login-overlay').classList.remove('active');
        document.getElementById('login-form').reset();
    } else {
        showToast('รหัสผ่านไม่ถูกต้อง กรุณาลองใหมี่อีกครั้ง', 'error');
        const pwField = document.getElementById('login-password');
        pwField.value = '';
        pwField.focus();
    }
}

// ฟังก์ชันออกจากระบบ
function logout() {
    sessionStorage.removeItem('isLoggedIn');
    showToast('ออกจากระบบเรียบร้อยแล้ว', 'info');
    checkLoginState();
    switchTab('dashboard');
}

// Variable to resolve delete confirmation Promise
let deleteResolver = null;

// Close delete confirmation modal
function closeDeleteConfirmModal() {
    document.getElementById('delete-confirm-overlay').classList.remove('active');
    document.getElementById('delete-password').value = '';
    if (deleteResolver) {
        deleteResolver(false);
        deleteResolver = null;
    }
}

// Handle delete confirm form submission
async function handleDeleteConfirmSubmit(e) {
    e.preventDefault();
    const pwInput = document.getElementById('delete-password').value;
    const hashed = await sha256(pwInput);
    
    // Hashed password "watwanghin99"
    const correctHash = 'c95d212c9cb02af457011c5b2d28967c40596e74ad8a99ee91afba35f139199f';
    
    if (hashed === correctHash) {
        document.getElementById('delete-confirm-overlay').classList.remove('active');
        document.getElementById('delete-password').value = '';
        if (deleteResolver) {
            deleteResolver(true);
            deleteResolver = null;
        }
    } else {
        showToast('รหัสผ่านยืนยันไม่ถูกต้อง ไม่สามารถลบข้อมูลได้', 'error');
        const pwField = document.getElementById('delete-password');
        pwField.value = '';
        pwField.focus();
    }
}

// Request permission to delete using custom modal
function askForDeletePermission(message) {
    return new Promise((resolve) => {
        document.getElementById('delete-confirm-message').innerText = message;
        document.getElementById('delete-password').value = '';
        document.getElementById('delete-confirm-overlay').classList.add('active');
        
        // Focus the input field after display transitions
        setTimeout(() => {
            document.getElementById('delete-password').focus();
        }, 100);
        
        deleteResolver = resolve;
    });
}

// Confirm and delete monk profile entirely
async function confirmDeleteMonk() {
    const monkId = document.getElementById('form-monk-id').value;
    if (!monkId) {
        showToast('ไม่พบรหัสประจำตัวพระสงฆ์ที่ต้องการลบ', 'error');
        return;
    }
    
    const monk = dbData.monks.find(m => m.id === monkId);
    if (!monk) {
        showToast('ไม่พบข้อมูลพระสงฆ์ในฐานข้อมูล', 'error');
        return;
    }
    
    const displayName = monk.dharma_name || monk.lay_name || monkId;
    const confirmMessage = `คุณแน่ใจหรือไม่ที่จะลบข้อมูลประวัติสุขภาพของ "${displayName}" ออกจากระบบทั้งหมดอย่างถาวร?`;
    
    const hasPermission = await askForDeletePermission(confirmMessage);
    if (hasPermission) {
        // Remove monk from local DB
        dbData.monks = dbData.monks.filter(m => m.id !== monkId);
        
        // Refresh Application UI
        initializeApplication();
        
        // Auto-save database to disk/cloud!
        await saveDatabaseToServer();
        
        // Switch to Registry
        switchTab('registry');
        resetForm(false);
        showToast(`ลบข้อมูลประวัติของ ${displayName} เรียบร้อยแล้ว`, 'success');
    }
}

// Toggle sidebar open/close on mobile
function toggleSidebar() {
    const sidebar = document.querySelector('.sidebar');
    if (sidebar) {
        sidebar.classList.toggle('active');
    }
}
