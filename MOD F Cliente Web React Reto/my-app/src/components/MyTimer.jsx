import React, {Fragment, useState, useEffect} from 'react';

export default function MyTimer () {

  const [count,setCount] = useState(0)

  useEffect(() => {
    // Side effect logic: set up a timer
    const intervalId = setInterval(() => {
      setCount(prevCount => prevCount + 1); // Use functional update for count
    }, 1000);

    // Cleanup function: runs before the next effect or unmount
    return () => {
      clearInterval(intervalId);
    };
  }, []); // Empty dependency array means it runs once on mount
  
  
  return (
    <div className="row">
      <p> Temporizador: </p>
      <p> {count} </p>
    </div>
  );
};
