/* eslint-disable */

var data = [];
var dataCount = 10;
var startTime = 0;
var categories = ["Dataset", "Resolution", "Amort Level"];
var types = [
  {name: "JS Heap", color: "#7b9ce1"},
  {name: "Documents", color: "#bd6d6c"},
  {name: "Nodes", color: "#75d874"},
  {name: "Listeners", color: "#e0bc78"},
  {name: "GPU Memory", color: "#dc77dc"},
  {name: "GPU", color: "#72b362"}
];

var colors = {
  categoryA: "#7b9ce1",
  categoryB: "#bd6d6c",
  categoryC: "#75d874"
};

// Generate mock data
// ['categoryA', 'categoryB', 'categoryC'].forEach(function (category, index) {
//   var baseTime = startTime;
//   for (var i = 0; i < dataCount; i++) {
//     var typeItem = types[Math.round(Math.random() * (types.length - 1))];
//     var duration = Math.round(Math.random() * 10000);
//     data.push({
//       name: typeItem.name,
//       category: category,
//       value: [index, baseTime, (baseTime += duration), duration],
//       itemStyle: {
//         normal: {
//           color: colors[category]
//         }
//       }
//     });
//     baseTime += Math.round(Math.random() * 2000);
//   }
// });

console.log(data);

data = [
  {
    name: "Dataset: beam",
    category: "categoryA",
    value: [0, 0, 30000, "Dataset: beam"],
    itemStyle: {
      normal: {
        color: colors["categoryA"]
      }
    }
  },
  {
    name: "Resolution: 2k",
    category: "categoryB",
    value: [1, 0, 10000, "Resolution: 2k"],
    itemStyle: {
      normal: {
        color: colors["categoryB"]
      }
    }
  },
  {
    name: "Amort Level: Off",
    category: "categoryC",
    value: [2, 0, 1000, "Amort Level: Off"],
    itemStyle: {
      normal: {
        color: colors["categoryC"]
      }
    }
  },
  {
    name: "Amort Level: 2",
    category: "categoryC",
    value: [2, 1000, 2000, "Amort Level: 2"],
    itemStyle: {
      normal: {
        color: colors["categoryC"]
      }
    }
  },
  {
    name: "Amort Level: 3",
    category: "categoryC",
    value: [2, 2000, 3000, "Amort Level: 3"],
    itemStyle: {
      normal: {
        color: colors["categoryC"]
      }
    }
  },
  {
    name: "Resolution: 4k",
    category: "categoryB",
    value: [1, 20000, 30000, 10000],
    itemStyle: {
      normal: {
        color: colors["categoryB"]
      }
    }
  },
  {
    name: "Amort Level: Off",
    category: "categoryC",
    value: [2, 20000, 21000, 1000],
    itemStyle: {
      normal: {
        color: colors["categoryC"]
      }
    }
  },
  {
    name: "Amort Level: 2",
    category: "categoryC",
    value: [2, 21000, 22000, 1000],
    itemStyle: {
      normal: {
        color: colors["categoryC"]
      }
    }
  },
  {
    name: "Amort Level: 3",
    category: "categoryC",
    value: [2, 22000, 23000, 1000],
    itemStyle: {
      normal: {
        color: colors["categoryC"]
      }
    }
  },
  {
    name: "Dataset: droplet",
    category: "categoryA",
    value: [0, 40000, 70000, 30000],
    itemStyle: {
      normal: {
        color: colors["categoryA"]
      }
    }
  }
];

function renderItem(params, api) {
  console.log(params);
  var categoryIndex = api.value(0);
  var start = api.coord([api.value(1), categoryIndex]);
  var end = api.coord([api.value(2), categoryIndex]);
  var height = api.size([0, 1])[1] * 0.6;
  var rectShape = echarts.graphic.clipRectByRect(
    {
      x: start[0],
      y: start[1] - height / 2,
      width: end[0] - start[0],
      height: height
    },
    {
      x: params.coordSys.x,
      y: params.coordSys.y,
      width: params.coordSys.width,
      height: params.coordSys.height
    }
  );
  return (
    rectShape && {
      type: "rect",
      transition: ["shape"],
      shape: rectShape,
      style: api.style(),
      textConfig: {
        position: "insideLeft"
      },
      textContent: {
        style: {
          fill: "#fff",
          text: api.value(3),
          fontFamily: "system-ui",
          overflow: "truncate",
          ellipsis: "..",
          width: end[0] - start[0],
          truncateMinChar: 1
        }
      }
    }
  );
}
option = {
  tooltip: {},
  dataZoom: [
    {
      type: "slider",
      xAxisIndex: "all",
      top: "75%",
      filterMode: "weakFilter"
    },
    {
      type: "inside"
    }
  ],
  grid: [
    {top: "2%", height: "70%"},
    {top: "80%", height: "10%"}
  ],
  xAxis: [
    {
      gridIndex: 0,
      min: 0,
      max: 70000
    },
    {
      gridIndex: 1,
      min: 0,
      max: 70000
    }
  ],
  yAxis: [
    {
      min: 0,
      max: 300,
      gridIndex: 0,
      type: "value"
    },
    {
      gridIndex: 1,
      data: categories
    }
  ],
  series: [
    {
      type: "line",
      data: [
        [0, 150],
        [1000, 170],
        [10000, 250],
        [20000, 120],
        [30000, 210],
        [40000, 180],
        [50000, 220],
        [60000, 270],
        [70000, 300]
      ],
      // markArea: {
      //   data: data.map((d) => [
      //     {
      //       xAxis: d.value[1],
      //       itemStyle: { color: colors[d.category], opacity: 0.666 }
      //     },
      //     { xAxis: d.value[2] }
      //   ])
      // },
      xAxisIndex: 0,
      yAxisIndex: 0
    },
    {
      type: "custom",
      renderItem: renderItem,
      xAxisIndex: 1,
      yAxisIndex: 1,
      itemStyle: {
        opacity: 0.8
      },
      encode: {
        x: [1, 2],
        y: 0
      },
      data: data,
      tooltip: {
        formatter: function (params) {
          return params.marker + params.name;
        }
      }
    }
  ]
};
