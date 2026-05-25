// 請將 'YOUR_API_KEY' 替換為你從氣象署申請的 32 位元授權碼
// 名稱：氣象觀測站-全測站逐時氣象資料 (O-A0001-001)
const API_URL = 'https://opendata.cwa.gov.tw/api/v1/rest/datastore/O-A0001-001?Authorization=YOUR_API_KEY'; 

function fetchRainData(layer) {
    console.log('正在從「氣象觀測站-全測站逐時氣象資料」API 獲取資料...');
    fetch(API_URL)
        .then(response => {
            if (!response.ok) {
                if (response.status === 401) {
                    throw new Error('API Key 無效 (401)。請確認 Authorization 參數是否正確。');
                }
                throw new Error(`HTTP 錯誤！狀態碼: ${response.status}`);
            }
            return response.json();
        })
        .then(data => {
            // 針對 O-A0001-001，主要的資料陣列名稱是 records.Station
            if (!data.records || !data.records.Station) {
                console.error('API 回傳結構異常:', data);
                throw new Error('API 回傳格式不符合預期 (找不到 records.Station)。');
            }

            console.log('成功獲取資料，站點數量:', data.records.Station.length);
            const stations = data.records.Station;
            if (stations.length === 0) {
                console.warn('API 回傳資料為空，請確認 API 網址或參數是否正確。');
            }
            updateMap(stations, layer);
        })
        .catch(error => {
            console.error("詳細錯誤訊息:", error);
            alert("無法載入資料: " + error.message);
        });
}

function getRainColor(amount) {
    if (amount <= 0 || isNaN(amount)) return '#bdc3c7'; // 灰色
    if (amount <= 10) return '#3498db'; // 藍
    if (amount <= 20) return '#2ecc71'; // 綠
    if (amount <= 40) return '#f1c40f'; // 黃
    if (amount <= 80) return '#e67e22'; // 橘
    return '#e74c3c';
}

function updateMap(data, layer) {
    layer.clearLayers();
    
    data.forEach(station => {
        // 根據 Swagger O-A0001-001 結構解析
        const stationName = station.StationName || '未知站點';
        const stationId = station.StationId || 'N/A';
        const lat = parseFloat(station.GeoInfo?.Coordinates?.[0]?.Latitude);
        const lon = parseFloat(station.GeoInfo?.Coordinates?.[0]?.Longitude);
        const county = station.GeoInfo?.CountyName || '';
        const town = station.GeoInfo?.TownName || '';

        // 從 WeatherElement 陣列中篩選出名稱為 'Now' (一小時累積雨量) 的要素
        const rainElement = station.WeatherElement?.find(el => 
            el.ElementName === 'Now' || el.ElementName === 'RAIN' || el.ElementName === 'Precipitation'
        );
        const rawRainfall = rainElement?.ElementValue?.[0]?.value;
        const rainfall = parseFloat(rawRainfall);

        // 格式化觀測時間
        const obsTime = station.ObsTime?.DateTime ? new Date(station.ObsTime.DateTime).toLocaleString('zh-TW') : '無資料';

        // 確保座標有效且數值不是異常值代碼 (例如 -99)
        if (!isNaN(lat) && !isNaN(lon)) {
            const isUnderMaintenance = rainfall < 0 || isNaN(rainfall);
            const markerColor = getRainColor(isUnderMaintenance ? -1 : rainfall);

            L.circleMarker([lat, lon], {
                radius: 8,
                color: markerColor,
                fillColor: markerColor,
                fillOpacity: 0.6,
                weight: 1
            })
            .addTo(layer)
            .bindPopup(`
                <div style="min-width: 160px;">
                    <strong style="font-size: 1.1em;">${stationName} (${stationId})</strong><br/>
                    <small style="color: #666;">${county}${town}</small><hr style="margin: 5px 0; border: 0; border-top: 1px solid #eee;"/>
                    <b>當前雨量:</b> <span style="color: ${isUnderMaintenance ? '#666' : markerColor}; font-weight: bold;">${!isUnderMaintenance ? rainfall + ' mm' : '設備維修中'}</span><br/>
                    <b>觀測時間:</b> <span style="font-size: 0.9em; color: #555;">${obsTime}</span><br/>
                    <a href="https://hdps.cwa.gov.tw/static/state.html" target="_blank" style="display: block; margin-top: 5px; font-size: 0.8em; color: #3498db; text-decoration: none;">➔ 查看官方測站狀態清單</a>
                </div>
            `);
        }
    });
    console.log('地圖上的雨量點位已更新完成');
}

/**
 * 為地圖添加雨量分級圖例
 */
function addLegend(map) {
    const legend = L.control({ position: 'bottomright' });

    legend.onAdd = function () {
        const div = L.DomUtil.create('div', 'info legend');
        const grades = [0, 10, 20, 40, 80];
        const labels = ['無降雨', '1-10', '11-20', '21-40', '41-80', '80+'];
        
        div.innerHTML = '<strong>雨量分級 (mm)</strong><br>';

        for (let i = 0; i < grades.length; i++) {
            div.innerHTML +=
                '<i style="background:' + getRainColor(grades[i] + 1) + '"></i> ' +
                grades[i] + (grades[i + 1] ? '&ndash;' + grades[i + 1] + '<br>' : '+');
        }
        return div;
    };

    legend.addTo(map);
}

function initMap() {
    // 啟用 preferCanvas 以提升大量點位時的流暢度
    const map = L.map('map', {
        preferCanvas: true
    }).setView([23.5, 121], 7);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap contributors'
    }).addTo(map);

    addLegend(map); // 初始化圖例

    const rainLayer = L.layerGroup().addTo(map);
    
    fetchRainData(rainLayer);
    setInterval(() => {
        fetchRainData(rainLayer);
    }, 300000);
}

initMap();