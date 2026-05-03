const { ipcRenderer } = require('electron');
const ePub = require('epubjs').default || require('epubjs');
const path = require('path');
const fs = require('fs');

// UI Elements
const btnOpen = document.getElementById('btn-open');
const btnOpenLarge = document.getElementById('btn-open-large');
const btnTheme = document.getElementById('btn-theme');
const btnZoomIn = document.getElementById('btn-zoom-in');
const btnZoomOut = document.getElementById('btn-zoom-out');
const btnToc = document.getElementById('btn-toc');
const btnCloseSidebar = document.getElementById('btn-close-sidebar');
const sidebar = document.getElementById('sidebar');
const tocList = document.getElementById('toc-list');
const paperContainer = document.getElementById('paper-container');
const emptyState = document.getElementById('empty-state');
const bookTitle = document.getElementById('book-title');
const progressContainer = document.getElementById('progress-container');
const progressBar = document.getElementById('progress-bar');
const progressText = document.getElementById('progress-text');

let book = null;
let rendition = null;
let currentPath = null;
let currentZoom = 1;

// Zoom Management
if (btnZoomIn && btnZoomOut) {
    btnZoomIn.addEventListener('click', () => {
        if (rendition) {
            currentZoom = Math.min(currentZoom + 0.1, 3);
            applyZoom();
        }
    });

    btnZoomOut.addEventListener('click', () => {
        if (rendition) {
            currentZoom = Math.max(currentZoom - 0.1, 0.5);
            applyZoom();
        }
    });
}

function applyZoom() {
    paperContainer.style.zoom = ''; // Remove CSS zoom to prevent iframe rendering bugs
    paperContainer.style.maxWidth = `${800 * currentZoom}px`;
    if (rendition) {
        rendition.themes.fontSize(`${currentZoom * 18}px`);
    }
    setTimeout(() => {
        if (rendition) rendition.resize();
    }, 50);
}

// Theme Management
let isDarkMode = localStorage.getItem('theme') === 'dark';
applyTheme();

btnTheme.addEventListener('click', () => {
    isDarkMode = !isDarkMode;
    localStorage.setItem('theme', isDarkMode ? 'dark' : 'light');
    applyTheme();
    updateRenditionTheme();
});

function applyTheme() {
    document.documentElement.setAttribute('data-theme', isDarkMode ? 'dark' : 'light');
    btnTheme.innerHTML = isDarkMode ? '<i class="ri-sun-line"></i>' : '<i class="ri-moon-line"></i>';
}

function updateRenditionTheme() {
    if (rendition) {
        const theme = isDarkMode ? {
            body: { background: 'transparent !important', color: '#e5e7eb !important', padding: '40px 60px !important' },
            p: { color: '#e5e7eb !important', 'font-family': "'Merriweather', serif !important", 'line-height': '1.8 !important' },
            h1: { color: '#e5e7eb !important' },
            h2: { color: '#e5e7eb !important' },
            h3: { color: '#e5e7eb !important' },
            a: { color: '#60a5fa !important' },
            '::-webkit-scrollbar': { 'width': '8px', 'height': '8px' },
            '::-webkit-scrollbar-track': { 'background': 'transparent' },
            '::-webkit-scrollbar-thumb': { 'background': '#374151', 'border-radius': '4px' },
            '::-webkit-scrollbar-thumb:hover': { 'background': '#9ca3af' }
        } : {
            body: { background: 'transparent !important', color: '#333333 !important', padding: '40px 60px !important' },
            p: { color: '#333333 !important', 'font-family': "'Merriweather', serif !important", 'line-height': '1.8 !important' },
            h1: { color: '#333333 !important' },
            h2: { color: '#333333 !important' },
            h3: { color: '#333333 !important' },
            a: { color: '#3b82f6 !important' },
            '::-webkit-scrollbar': { 'width': '8px', 'height': '8px' },
            '::-webkit-scrollbar-track': { 'background': 'transparent' },
            '::-webkit-scrollbar-thumb': { 'background': '#e5e7eb', 'border-radius': '4px' },
            '::-webkit-scrollbar-thumb:hover': { 'background': '#6b7280' }
        };
        rendition.themes.register("custom", theme);
        rendition.themes.select("custom");
    }
}

// Sidebar Management
btnToc.addEventListener('click', () => {
    sidebar.classList.toggle('open');
});

btnCloseSidebar.addEventListener('click', () => {
    sidebar.classList.remove('open');
});

// Open File Handlers
btnOpen.addEventListener('click', openFile);
btnOpenLarge.addEventListener('click', openFile);

async function openFile() {
    const filePath = await ipcRenderer.invoke('open-file-dialog');
    if (filePath) {
        loadBook(filePath);
    }
}

// Load Book
async function loadBook(filePath) {
    if (book) {
        book.destroy();
    }
    
    currentPath = filePath;
    emptyState.style.display = 'none';
    paperContainer.style.display = 'block';
    progressContainer.style.display = 'block';
    progressText.style.display = 'block';

    const fileData = fs.readFileSync(filePath);
    const arrayBuffer = fileData.buffer.slice(fileData.byteOffset, fileData.byteOffset + fileData.byteLength);

    book = ePub(arrayBuffer);
    
    // Extract title
    book.loaded.metadata.then(meta => {
        bookTitle.textContent = meta.title || path.basename(filePath);
    });

    // Extract TOC
    book.loaded.navigation.then(nav => {
        tocList.innerHTML = '';
        
        function renderNavItems(navItems, parent) {
            navItems.forEach(navItem => {
                const li = document.createElement('li');
                li.className = 'toc-item';
                li.dataset.href = navItem.href; // Store href for highlighting
                li.textContent = navItem.label;
                li.addEventListener('click', (e) => {
                    e.stopPropagation();
                    rendition.display(navItem.href);
                    sidebar.classList.remove('open');
                });
                parent.appendChild(li);

                if (navItem.subitems && navItem.subitems.length > 0) {
                    const subUl = document.createElement('ul');
                    subUl.className = 'toc-sublist';
                    subUl.style.paddingLeft = '15px';
                    subUl.style.listStyle = 'none';
                    renderNavItems(navItem.subitems, subUl);
                    parent.appendChild(subUl);
                }
            });
        }
        
        renderNavItems(nav, tocList);
    });

    // Render with continuous vertical scrolling
    rendition = book.renderTo("viewer", {
        manager: "continuous",
        flow: "scrolled",
        width: "100%",
        height: "100%"
    });

    updateRenditionTheme();

    // Check for last page
    const lastLocation = localStorage.getItem(`epub-location-${filePath}`);
    
    if (lastLocation) {
        rendition.display(lastLocation);
    } else {
        rendition.display();
    }

    // Keep track of location and update TOC
    rendition.on("relocated", (location) => {
        localStorage.setItem(`epub-location-${filePath}`, location.start.cfi);
        
        // Wait for locations to be generated to update progress
        if (book.locations.length() > 0) {
            const percentage = Math.round(book.locations.percentageFromCfi(location.start.cfi) * 100);
            progressBar.style.width = `${percentage}%`;
            progressText.textContent = `${percentage}%`;
        }

        // Highlight active TOC item
        const activeHref = location.start.href;
        if (activeHref) {
            const items = tocList.querySelectorAll('.toc-item');
            
            // Remove active from all first
            items.forEach(item => item.classList.remove('active'));
            
            // Find the best match
            for (let i = 0; i < items.length; i++) {
                const item = items[i];
                if (item.dataset.href) {
                    const itemHref = item.dataset.href.split('#')[0];
                    const locHref = activeHref.split('#')[0];
                    
                    if (itemHref === locHref || itemHref.endsWith(locHref) || locHref.endsWith(itemHref)) {
                        item.classList.add('active');
                        // Optional: scroll sidebar to show active item
                        item.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                        break; // Only highlight the first matching section to prevent multiple highlights
                    }
                }
            }
        }
    });

    // Generate locations for progress
    book.ready.then(() => {
        return book.locations.generate(1600); // Generate locations based on 1600 chars per page
    }).then((locations) => {
        const currentLocation = rendition.currentLocation();
        if (currentLocation && currentLocation.start) {
            const percentage = Math.round(book.locations.percentageFromCfi(currentLocation.start.cfi) * 100);
            progressBar.style.width = `${percentage}%`;
            progressText.textContent = `${percentage}%`;
        }
    });
    
    // Handle scrolling via mousewheel inside iframe
    rendition.on("wheel", (event) => {
        // ePub.js can swallow wheel events, so we might need to handle them here if needed
        // For continuous scrolled flow, the native scrollbar of the rendition container should work.
    });
}

// Automatically load last opened book (optional improvement)
// For now, we wait for user to select.
