/* Canonical MIG route registry. Navigation metadata only; never use this as access control. */
(function(global){
  'use strict';
  const routes=Object.freeze({
    home:{path:'/',roles:['public']},
    login:{path:'/platform/',roles:['public']},
    admin:{path:'/admin/',roles:['founder','admin']},
    member:{path:'/member/',roles:['employee','department_director','project_manager','hr_manager','finance_manager','viewer']},
    founder:{path:'/workspaces/founder/',roles:['founder']},
    administration:{path:'/workspaces/admin/',roles:['founder','admin']},
    director:{path:'/workspaces/director/',roles:['department_director']},
    manager:{path:'/workspaces/manager/',roles:['project_manager']},
    employee:{path:'/workspaces/employee/',roles:['employee']},
    hr:{path:'/workspaces/hr/',roles:['hr_manager']},
    finance:{path:'/workspaces/finance/',roles:['finance_manager']},
    viewer:{path:'/workspaces/viewer/',roles:['viewer']}
  });
  function get(name){return routes[name]||null}
  function resolve(path){return Object.values(routes).find(route=>route.path===path)||null}
  global.MIGRoutes=Object.freeze({all:routes,get,resolve});
})(window);
