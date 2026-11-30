import React from 'react';

//Agergamos el archivo SensorDataTable para dar el formato a la tabla
export default function SensorDataTable({ datos = [] }) {
  return (
    <table>
      <th>#</th>
      <th>Segundo</th>
      <th>Dato</th>
      
      <tbody>
        {datos.map((item, index) => (
          <tr key={index}>
            <td>{index + 1}</td>
            <td>{item.segundo}s</td>
            <td>{item.dato}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
