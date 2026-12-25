// Stored stage codes 1–4 remain unchanged. Codes 5/6 are historical only.
export const years=[7,1,2,3,4,8,9]
export const validAcademicStage=value=>years.includes(Number(value))
export const yearLabel=value=>({7:"High School",1:"1st Year",2:"2nd Year",3:"3rd Year",4:"4th Year",8:"Postgrad",9:"Graduate",5:"Needs update",6:"Needs update"})[Number(value)]||"Not set"
