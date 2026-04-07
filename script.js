// Initialize Socket connection
const socket = (typeof io !== 'undefined') ? io() : null;

// State
let manifestData = [];
let html5QrcodeScanner;

// DOM Elements
const tableBody = document.getElementById('manifest-body');
const statTotal = document.getElementById('stat-total');
const statVerified = document.getElementById('stat-verified');
const statPending = document.getElementById('stat-pending');
const docNoEl = document.getElementById('doc-no');
const totalDispatchEl = document.getElementById('total-dispatch');
const scannerInput = document.getElementById('scanner-input');
const generationDate = document.getElementById('generation-date');

// Camera Elements
const btnCamera = document.getElementById('btn-camera');
const cameraContainer = document.getElementById('camera-container');
const btnStopCamera = document.getElementById('btn-stop-camera');

// Modal Elements
const modal = document.getElementById('data-modal');
const btnLoadData = document.getElementById('btn-load-data');
const closeModal = document.querySelector('.close-modal');
const dataInput = document.getElementById('data-input');
const btnLoadSample = document.getElementById('btn-load-sample');
const btnSaveData = document.getElementById('btn-save-data');

// Tabs & Upload Elements
const tabBtns = document.querySelectorAll('.tab-btn');
const textTab = document.getElementById('text-tab');
const pdfTab = document.getElementById('pdf-tab');
const pdfUpload = document.getElementById('pdf-upload');
const pdfStatus = document.getElementById('pdf-status');

// Print Elements
const btnPrint = document.getElementById('btn-print');
const toast = document.getElementById('toast');

// Sample Data
const sampleData = `Tracking Id	Forms Required	Order Id	RTS done on	Notes
5965576753231		OD337238267654088100	Apr 07, 2026 10:51 AM	EXPRESS FRAGILE
FMPP3899002770		OD437239747322986100	Apr 07, 2026 04:01 PM	EXPRESS FRAGILE
FMPC5958512687		OD437232950865072100	Apr 07, 2026 04:01 PM	EXPRESS
FMPP3899003599		OD437240883190365100	Apr 07, 2026 04:01 PM	EXPRESS FRAGILE`;

// Initialize
function init() {
    // Password Logic
    const loginOverlay = document.getElementById('login-overlay');
    const appContent = document.getElementById('app-content');
    const loginInput = document.getElementById('login-password');
    const btnLogin = document.getElementById('btn-login');
    const loginError = document.getElementById('login-error');

    function checkPassword() {
        if (loginInput.value === '0356') {
            loginOverlay.style.display = 'none';
            appContent.style.display = 'block';
            if (scannerInput) scannerInput.focus();
        } else {
            loginError.style.display = 'block';
        }
    }

    btnLogin.addEventListener('click', checkPassword);
    loginInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') checkPassword();
    });

    const now = new Date();
    const options = { month: 'short', day: '2-digit', year: 'numeric', hour: '2-digit', minute:'2-digit' };
    generationDate.textContent = now.toLocaleDateString('en-US', options);
    docNoEl.textContent = "2026" + String(now.getMonth()+1).padStart(2,'0') + String(now.getDate()).padStart(2,'0') + String(now.getHours()).padStart(2,'0') + String(now.getMinutes()).padStart(2,'0');

    setupEventListeners();
    setupSockets();

    // If socket isn't available (running static file), just load sample data locally
    if (!socket) {
        parseData(sampleData);
    }
}

function setupSockets() {
    if(!socket) return;

    const syncStatus = document.getElementById('sync-status');
    
    socket.on('connect', () => {
        if(syncStatus) {
            syncStatus.style.background = 'var(--success)';
            syncStatus.innerHTML = '<i class="fa-solid fa-cloud"></i> Live Sync On';
        }
    });

    socket.on('disconnect', () => {
        if(syncStatus) {
            syncStatus.style.background = 'var(--danger)';
            syncStatus.innerHTML = '<i class="fa-solid fa-cloud-disconnected"></i> Offline';
        }
    });

    socket.on('syncData', (serverData) => {
        manifestData = serverData;
        updateUI();
        if(manifestData.length > 0) {
            showToast('Data Synced Live', 'success');
        }
    });

    socket.on('itemVerified', (id) => {
        const index = manifestData.findIndex(r => r.id === id);
        if (index !== -1 && !manifestData[index].verified) {
            manifestData[index].verified = true;
            updateRowUI(manifestData[index]);
            playSound('success');
            showToast(`Verified: ${manifestData[index].trackingId}`, 'success');
        }
    });
}

function setupEventListeners() {
    // Scanner Input
    scannerInput.addEventListener('keypress', function(e) {
        if (e.key === 'Enter') {
            e.preventDefault();
            const scannedVal = this.value.trim();
            if(scannedVal) {
                verifyOrder(scannedVal);
                this.value = '';
            }
        }
    });

    document.addEventListener('click', (e) => {
        if (!e.target.closest('.modal') && !e.target.closest('#camera-container') && e.target.tagName !== 'INPUT' && e.target.tagName !== 'TEXTAREA' && e.target.tagName !== 'BUTTON') {
            scannerInput.focus();
        }
    });

    btnCamera.addEventListener('click', () => {
        cameraContainer.style.display = 'block';
        if (!html5QrcodeScanner) {
            html5QrcodeScanner = new Html5Qrcode("reader");
        }
        
        html5QrcodeScanner.start(
            { facingMode: "environment" },
            { fps: 10, qrbox: { width: 250, height: 100 } },
            (decodedText) => {
                verifyOrder(decodedText);
            },
            (errorMessage) => { }
        ).catch(err => {
            showToast("Error starting camera: " + err, "error");
        });
    });

    btnStopCamera.addEventListener('click', () => {
        if (html5QrcodeScanner && html5QrcodeScanner.isScanning) {
            html5QrcodeScanner.stop().then(() => {
                cameraContainer.style.display = 'none';
            });
        }
    });

    btnLoadData.addEventListener('click', () => {
        modal.classList.add('active');
        pdfStatus.textContent = "";
    });
    
    closeModal.addEventListener('click', () => modal.classList.remove('active'));
    
    btnLoadSample.addEventListener('click', () => {
        dataInput.value = sampleData;
    });

    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            tabBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            if (btn.dataset.tab === 'text-tab') {
                textTab.style.display = 'block';
                pdfTab.style.display = 'none';
            } else {
                textTab.style.display = 'none';
                pdfTab.style.display = 'block';
            }
        });
    });

    btnSaveData.addEventListener('click', async () => {
        const activeTab = document.querySelector('.tab-btn.active').dataset.tab;
        
        if (activeTab === 'text-tab') {
            if (dataInput.value.trim() === '') {
                showToast('Please enter some data', 'error');
                return;
            }
            parseData(dataInput.value);
            modal.classList.remove('active');
            scannerInput.focus();
        } else {
            if (pdfUpload.files.length === 0) {
                showToast('Please select a PDF file', 'error');
                return;
            }
            pdfStatus.textContent = "Extracting text from PDF... Please wait.";
            btnSaveData.disabled = true;
            
            try {
                const file = pdfUpload.files[0];
                const fileReader = new FileReader();
                fileReader.onload = async function() {
                    try {
                        const typedarray = new Uint8Array(this.result);
                        const pdf = await pdfjsLib.getDocument(typedarray).promise;
                        let fullText = "";
                        for (let i = 1; i <= pdf.numPages; i++) {
                            const page = await pdf.getPage(i);
                            const textContent = await page.getTextContent();
                            const pageStrings = textContent.items.map(item => item.str);
                            fullText += pageStrings.join(" ") + " \n ";
                        }
                        parsePdfText(fullText);
                        modal.classList.remove('active');
                        btnSaveData.disabled = false;
                        pdfStatus.textContent = "";
                        scannerInput.focus();
                    } catch (err) {
                        showToast('Error parsing PDF content', 'error');
                        btnSaveData.disabled = false;
                        pdfStatus.textContent = "Error parsing PDF.";
                    }
                };
                fileReader.readAsArrayBuffer(file);
            } catch (e) {
                showToast('Error reading PDF file', 'error');
                btnSaveData.disabled = false;
                pdfStatus.textContent = "";
            }
        }
    });

    btnPrint.addEventListener('click', () => {
        window.print();
    });
}

function parseData(rawTsv) {
    const lines = rawTsv.trim().split('\n');
    if (lines.length < 2) return;

    const newManifest = [];
    for (let i = 1; i < lines.length; i++) {
        const cols = lines[i].split('\t');
        newManifest.push({
            id: i,
            trackingId: cols[0] ? cols[0].trim() : '',
            forms: cols[1] || '',
            orderId: cols[2] ? cols[2].trim() : '',
            rts: cols[3] || '',
            notes: cols[4] || '',
            verified: false
        });
    }

    if (socket) {
        socket.emit('loadData', newManifest);
    } else {
        manifestData = newManifest;
        updateUI();
    }
}

function parsePdfText(text) {
    const words = text.split(/\s+/).filter(w => w.trim() !== "");
    let counter = 1;
    const newManifest = [];
    
    for (let i = 0; i < words.length; i++) {
        if ((words[i].startsWith('OD') && words[i].length > 15) || 
            (words[i].length > 15 && /^\d+$/.test(words[i]))) {
            const orderId = words[i];
            let trackingId = "Unknown";
            
            for (let j = 1; j <= 10; j++) {
                if (i-j >= 0) {
                    const prevWord = words[i-j].replace(/[^a-zA-Z0-9]/g, ''); 
                    if (prevWord.startsWith("FMP") || prevWord.startsWith("SF") || prevWord.startsWith("AWB") || (prevWord.length >= 12 && /^\d+$/.test(prevWord))) {
                        trackingId = prevWord;
                        break;
                    }
                }
            }
            
            newManifest.push({
                id: counter++,
                trackingId: trackingId,
                forms: '',
                orderId: orderId,
                rts: 'Extracted via PDF',
                notes: '',
                verified: false
            });
        }
    }
    
    if(newManifest.length === 0) {
        showToast('No valid Order IDs found in this PDF.', 'warning');
    }
    
    if (socket) {
        socket.emit('loadData', newManifest);
    } else {
        manifestData = newManifest;
        updateUI();
    }
}

function updateUI() {
    tableBody.innerHTML = '';
    manifestData.forEach(row => {
        const tr = document.createElement('tr');
        tr.id = `row-${row.id}`;
        if (row.verified) tr.classList.add('row-verified');
        
        tr.innerHTML = `
            <td>${row.id}</td>
            <td>${row.trackingId}</td>
            <td>${row.forms}</td>
            <td>${row.orderId}</td>
            <td>${row.rts}</td>
            <td>${row.notes}</td>
            <td class="hide-on-print">
                <span class="badge ${row.verified ? 'badge-verified' : 'badge-pending'}" id="status-${row.id}">
                    ${row.verified ? 'Verified' : 'Pending'}
                </span>
            </td>
        `;
        tableBody.appendChild(tr);
    });
    updateStats();
}

function updateRowUI(rowItem) {
    const tr = document.getElementById(`row-${rowItem.id}`);
    if(tr) tr.classList.add('row-verified');
    
    const badge = document.getElementById(`status-${rowItem.id}`);
    if(badge) {
        badge.className = 'badge badge-verified';
        badge.textContent = 'Verified';
    }
    updateStats();
    if(tr) tr.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function updateStats() {
    const total = manifestData.length;
    const verified = manifestData.filter(r => r.verified).length;
    const pending = total - verified;

    statTotal.textContent = total;
    statVerified.textContent = verified;
    statPending.textContent = pending;
    totalDispatchEl.textContent = total;
}

function verifyOrder(scannedCode) {
    const cleanCode = scannedCode.trim().toLowerCase();
    if (!cleanCode) return;

    const index = manifestData.findIndex(r => {
        const tId = r.trackingId ? r.trackingId.toLowerCase() : '';
        const oId = r.orderId ? r.orderId.toLowerCase() : '';
        if (!tId && !oId) return false;
        
        if (tId === cleanCode || oId === cleanCode) return true;
        if (tId && tId.length >= 6 && cleanCode.includes(tId)) return true;
        if (oId && oId.length >= 6 && cleanCode.includes(oId)) return true;
        if (tId && tId.length >= 6 && tId.includes(cleanCode)) return true;
        if (oId && oId.length >= 6 && oId.includes(cleanCode)) return true;
        
        return false;
    });

    if (index !== -1) {
        if (manifestData[index].verified) {
            showToast('Order already verified!', 'warning');
            playSound('warning');
        } else {
            // Optimistic UI Update locally
            manifestData[index].verified = true;
            updateRowUI(manifestData[index]);
            playSound('success');
            showToast(`Verified: ${manifestData[index].trackingId}`, 'success');
            
            // Emit to server to sync to all other devices
            if (socket) {
                socket.emit('verifyOrder', manifestData[index].id);
            }
        }
    } else {
        showToast('Not Found: ' + scannedCode, 'error');
        playSound('error');
    }
}

function playSound(type) {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gainNode = ctx.createGain();
    osc.connect(gainNode);
    gainNode.connect(ctx.destination);
    
    if (type === 'success') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(800, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(1200, ctx.currentTime + 0.1);
        gainNode.gain.setValueAtTime(0.1, ctx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.1);
        osc.start(ctx.currentTime);
        osc.stop(ctx.currentTime + 0.1);
    } else if (type === 'error') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(300, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(150, ctx.currentTime + 0.2);
        gainNode.gain.setValueAtTime(0.2, ctx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.2);
        osc.start(ctx.currentTime);
        osc.stop(ctx.currentTime + 0.2);
    } else if (type === 'warning') {
        osc.type = 'square';
        osc.frequency.setValueAtTime(400, ctx.currentTime);
        gainNode.gain.setValueAtTime(0.1, ctx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.1);
        osc.start(ctx.currentTime);
        osc.stop(ctx.currentTime + 0.1);
    }
}

let toastTimeout;
function showToast(message, type = 'success') {
    toast.textContent = message;
    toast.className = 'toast';
    toast.classList.add(type);
    toast.classList.add('show');
    
    let icon = '';
    if(type === 'success') icon = '<i class="fa-solid fa-circle-check"></i> ';
    if(type === 'error') icon = '<i class="fa-solid fa-circle-xmark"></i> ';
    if(type === 'warning') icon = '<i class="fa-solid fa-triangle-exclamation"></i> ';
    
    toast.innerHTML = icon + message;
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => { toast.classList.remove('show'); }, 3000);
}

init();
